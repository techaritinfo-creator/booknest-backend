
import Booking from '../models/Booking.js'
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'
import AdditionalItem from '../models/AdditionalItem.js'
import Razorpay from 'razorpay'
import PaymentSettings from '../models/PaymentSettings.js'
import { decryptSecret } from '../utils/secretCrypto.js'
import Tax from '../models/Tax.js'
import Availability from '../models/Availability.js'
import crypto from 'crypto'
import mongoose from 'mongoose'
import { getGridFSBucket } from '../config/db.js'

const getRazorpayInstance = async () => {
  const settings = await PaymentSettings.findOne({
    provider: 'razorpay'
  })

  if (
    !settings ||
    !settings.isEnabled ||
    !settings.keyId ||
    !settings.encryptedKeySecret
  ) {
    throw new Error('Razorpay payment gateway is not configured or enabled.')
  }

  const keySecret = decryptSecret(settings.encryptedKeySecret)

  return {
    razorpay: new Razorpay({
      key_id: settings.keyId,
      key_secret: keySecret
    }),
    keyId: settings.keyId
  }
}

// Calculate booking price from final calendar prices
const calculateDailyPricing = async (
  propertyId,
  checkIn,
  checkOut,
  persons
) => {
  const pricing = await Pricing.findOne({ propertyId })

  if (!pricing) {
    throw new Error('Pricing has not been configured yet.')
  }

  const startDate = new Date(`${checkIn}T00:00:00.000Z`)
  const endDate = new Date(`${checkOut}T00:00:00.000Z`)

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate.toISOString().slice(0, 10) !== checkIn ||
    endDate.toISOString().slice(0, 10) !== checkOut ||
    startDate >= endDate
  ) {
    throw new Error('Please select valid check-in and check-out dates.')
  }

  const dailyPricing = []

  for (
    let date = new Date(startDate);
    date < endDate;
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    const dateKey = date.toISOString().slice(0, 10)

    const calendarEntry = pricing.calendarPrices.find(
      item => item.date === dateKey
    )

    const savedRate = calendarEntry?.rates.find(
      rate => Number(rate.persons) === Number(persons)
    )

    if (!savedRate || Number(savedRate.amount) <= 0) {
      throw new Error(
        `Price not available for ${dateKey} for ${persons} persons. Please contact us.`
      )
    }

    dailyPricing.push({
      date: new Date(`${dateKey}T00:00:00.000Z`),
      persons: Number(persons),
      amount: Number(savedRate.amount),
      pricingType: savedRate.pricingType
    })
  }

  return dailyPricing
}

// Calculate food packages using actual database prices
const calculateFoodTotal = async selectedMeals => {
  if (!Array.isArray(selectedMeals)) {
    throw new Error('Invalid food package selection.')
  }

  if (selectedMeals.length === 0) {
    return {
      selectedMeals: [],
      foodTotal: 0
    }
  }

  const itemIds = selectedMeals.map(item => item.itemId)

  if (
    itemIds.some(id => !id) ||
    new Set(itemIds.map(String)).size !== itemIds.length
  ) {
    throw new Error('Invalid or duplicate food package selection.')
  }

  const items = await AdditionalItem.find({
    _id: { $in: itemIds },
    type: 'meal',
    active: true
  })

  if (items.length !== selectedMeals.length) {
    throw new Error('One or more selected food packages are unavailable.')
  }

  const selectedMealDetails = selectedMeals.map(selection => {
    const item = items.find(
      dbItem => dbItem._id.toString() === String(selection.itemId)
    )

    const quantity = Number(selection.quantity)

    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Please provide a valid food package quantity.')
    }

    const price = Number(item.price)

    return {
      itemId: item._id,
      name: item.name,
      quantity,
      price,
      total: price * quantity
    }
  })

  const foodTotal = selectedMealDetails.reduce(
    (total, item) => total + item.total,
    0
  )

  return {
    selectedMeals: selectedMealDetails,
    foodTotal
  }
}

// Generate normal booking receipt number
const generateReceiptNumber = () => {
  const date = new Date()
  const datePart = date.toISOString().slice(0, 10).replace(/-/g, '')
  const randomPart = Math.floor(1000 + Math.random() * 9000)

  return `TF-${datePart}-${randomPart}`
}
// Create historical tax snapshot for booking receipts
const createTaxSnapshot = (taxes, subtotal, nights) => {
  return taxes.map(tax => {
    const taxValue = Number(tax.value)

    const amount = tax.unit === 'Percentage'
      ? subtotal * taxValue / 100
      : taxValue * nights

    return {
      taxId: tax._id,
      name: tax.name,
      description: tax.description || '',
      value: taxValue,
      unit: tax.unit,
      amount: Number(amount.toFixed(2))
    }
  })
}

// Calculate Booking Price
export const createBooking = async (req, res) => {
  try {
    const {
      guestName,
      guestEmail,
      guestPhone,
      checkIn,
      checkOut,
      adults,
      children,
      selectedMeals = []
    } = req.body

    if (!guestName || !guestEmail || !guestPhone || !checkIn || !checkOut) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required booking details.'
      })
    }

    const adultCount = Number(adults)
    const childCount = Number(children || 0)

    if (
      !Number.isInteger(adultCount) ||
      !Number.isInteger(childCount) ||
      adultCount < 1 ||
      childCount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid guest counts.'
      })
    }

    const property = await Property.findOne({ isActive: true })

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const totalPersons = adultCount

    if (totalPersons > property.maxOccupancy) {
      return res.status(400).json({
        success: false,
        message: `Maximum occupancy is ${property.maxOccupancy} persons.`
      })
    }

    const dailyPricing = await calculateDailyPricing(
      property._id,
      checkIn,
      checkOut,
      totalPersons
    )

    const nights = dailyPricing.length

    // Farmhouse total
    const baseAmount = dailyPricing.reduce(
      (total, item) => total + item.amount,
      0
    )

    // Food total
    const foodResult = await calculateFoodTotal(selectedMeals)

    // Fetch active taxes
    const activeTaxes = await Tax.find({ active: true })

   // Final subtotal: Farmhouse + Food
const subtotal = baseAmount + foodResult.foodTotal

// Calculate all taxes on final booking subtotal
const taxBreakdown = activeTaxes.map(tax => {
  const taxValue = Number(tax.value)

  const amount = tax.unit === 'Percentage'
    ? subtotal * taxValue / 100
    : taxValue * nights

  return {
    taxId: tax._id,
    name: tax.name,
    unit: tax.unit,
    value: taxValue,
    amount: Number(amount.toFixed(2))
  }
})

// Total of all taxes
const taxAmount = Number(
  taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0).toFixed(2)
)

// Final booking amount
const grandTotal = Number((subtotal + taxAmount).toFixed(2))

// Keep daily pricing details without daily tax calculation
const dailyBreakdown = dailyPricing.map(day => ({
  date: day.date,
  farmhouseAmount: day.amount,
  total: day.amount
}))

    return res.status(200).json({
      success: true,
      message: 'Booking pricing calculated successfully.',
      data: {
        dailyPricing,
        dailyBreakdown,
        selectedMeals: foodResult.selectedMeals,
        totalPersons,
        nights,
        baseAmount,
        foodTotal: foodResult.foodTotal,
        subtotal: Number(subtotal.toFixed(2)),
       taxBreakdown,
        taxAmount,
        grandTotal
      }
    })
  } catch (error) {
    console.error('Booking Price Calculation Error:', error)

    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to calculate booking pricing.'
    })
  }
}

// Get all bookings for Admin

export const getAllBookings = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .sort({ createdAt: -1 })
      .lean()

    const bucket = getGridFSBucket()
    const encryptionKey = Buffer.from(
      process.env.IDENTITY_ENCRYPTION_KEY,
      'hex'
    )

    if (encryptionKey.length !== 32) {
      throw new Error('Invalid identity encryption key')
    }

    const bookingsWithDocuments = []

    for (const booking of bookings) {
      if (!booking.identityDocument?.storageKey) {
        bookingsWithDocuments.push(booking)
        continue
      }

      try {
        const fileId = new mongoose.Types.ObjectId(
          booking.identityDocument.storageKey
        )

        const files = await bucket.find({ _id: fileId }).toArray()
        const file = files[0]

        if (!file || !file.metadata?.iv || !file.metadata?.authTag) {
          bookingsWithDocuments.push({
            ...booking,
            identityDocument: {
              ...booking.identityDocument,
              pdfData: null
            }
          })
          continue
        }

        const chunks = []

        await new Promise((resolve, reject) => {
          const downloadStream = bucket.openDownloadStream(fileId)

          downloadStream.on('data', chunk => chunks.push(chunk))
          downloadStream.on('error', reject)
          downloadStream.on('end', resolve)
        })

        const encryptedBuffer = Buffer.concat(chunks)

        const decipher = crypto.createDecipheriv(
          'aes-256-gcm',
          encryptionKey,
          Buffer.from(file.metadata.iv, 'hex')
        )

        decipher.setAuthTag(
          Buffer.from(file.metadata.authTag, 'hex')
        )

        const decryptedPDF = Buffer.concat([
          decipher.update(encryptedBuffer),
          decipher.final()
        ])

        bookingsWithDocuments.push({
          ...booking,
          identityDocument: {
            ...booking.identityDocument,
            pdfData: decryptedPDF.toString('base64')
          }
        })

      } catch (documentError) {
        console.error(
          `Identity document error for booking ${booking.bookingId}:`,
          documentError
        )

        bookingsWithDocuments.push({
          ...booking,
          identityDocument: {
            ...booking.identityDocument,
            pdfData: null
          }
        })
      }
    }

    return res.status(200).json({
      success: true,
      count: bookingsWithDocuments.length,
      data: bookingsWithDocuments
    })

  } catch (error) {
    console.error('Get Bookings Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch bookings'
    })
  }
}
export const createOrder = async (req, res) => {
  let identityFileId = null
  let identityClaimToken = null

  try {
    const {
      guestName,
      guestEmail,
      guestPhone,
      guestWhatsApp,
      guestAddress,
      guestCity,
      guestCountry,
      checkIn,
      checkOut,
      adults,
      children,
      selectedMeals,
      specialRequests,
      identityUploadId
    } = req.body

    // 1. Validate guest details
    if (!guestName?.trim() || !guestEmail?.trim() || !guestPhone?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Guest name, email and phone are required.'
      })
    }

    // 2. Validate identity upload ID
    if (
      !identityUploadId ||
      !mongoose.Types.ObjectId.isValid(identityUploadId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please upload your identity document first.'
      })
    }

    const bucket = getGridFSBucket()
    const uploadObjectId = new mongoose.Types.ObjectId(identityUploadId)

    // 3. Find uploaded identity document
    const identityFiles = await bucket
      .find({ _id: uploadObjectId })
      .toArray()

    const identityFile = identityFiles[0]

    if (
      !identityFile ||
      !identityFile.metadata ||
      identityFile.metadata.consumed !== false ||
      new Date(identityFile.metadata.expiresAt) <= new Date() ||
      identityFile.metadata.guestEmail !== guestEmail.trim().toLowerCase()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Identity document is invalid or expired. Please upload again.'
      })
    }

    // 4. Validate dates
    if (
      !checkIn ||
      !checkOut ||
      isNaN(Date.parse(checkIn)) ||
      isNaN(Date.parse(checkOut)) ||
      new Date(checkOut) <= new Date(checkIn)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please select valid check-in and check-out dates.'
      })
    }

    const adultCount = Number(adults)
    const childCount = Number(children || 0)

    if (
      !Number.isInteger(adultCount) ||
      adultCount < 1 ||
      !Number.isInteger(childCount) ||
      childCount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid guest count.'
      })
    }

    const startDate = new Date(checkIn)
    const endDate = new Date(checkOut)
    const now = new Date()

    // 5. Get active property
    const property = await Property.findOne({ isActive: true })

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    // 6. Check blocked dates
    const blockedDates = await Availability.find({
      propertyId: property._id,
      date: { $gte: startDate, $lt: endDate },
      isBlocked: true
    })

    if (blockedDates.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Selected dates are not available.'
      })
    }

    // 7. Check existing bookings and active holds
    const existingBooking = await Booking.findOne({
      propertyId: property._id,
      checkIn: { $lt: endDate },
      checkOut: { $gt: startDate },
      $or: [
        { bookingStatus: { $in: ['Confirmed', 'Completed'] } },
        {
          bookingStatus: 'Pending',
          holdExpiresAt: { $gt: now }
        }
      ]
    })

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'These dates have already been booked or are temporarily held.'
      })
    }

    // 8. Calculate farmhouse pricing
    const dailyPricing = await calculateDailyPricing(
      property._id,
      checkIn,
      checkOut,
      adultCount
    )

    const farmhouseAmount = dailyPricing.reduce(
      (sum, day) => sum + Number(day.amount),
      0
    )

    // 9. Calculate food packages
    const foodResult = await calculateFoodTotal(selectedMeals || [])

    const foodTotal = foodResult.foodTotal
    const subtotal = farmhouseAmount + foodTotal    
    // 10. Calculate taxes - same logic as calculateBookingPrice
    const taxes = await Tax.find({ active: true })
    
    const nights = dailyPricing.length
    
    const taxBreakdown = taxes.map(tax => {
      const taxValue = Number(tax.value)
    
      const amount = tax.unit === 'Percentage'
        ? subtotal * taxValue / 100
        : taxValue * nights
    
      return {
        taxId: tax._id,
        name: tax.name,
        unit: tax.unit,
        value: taxValue,
        amount: Number(amount.toFixed(2))
      }
    })
    
    // Total of all taxes
    const taxAmount = Number(
      taxBreakdown.reduce((sum, tax) => sum + tax.amount, 0).toFixed(2)
    )
    
    // Final booking amount
    const grandTotal = Number((subtotal + taxAmount).toFixed(2))
    if (!Number.isFinite(grandTotal) || grandTotal <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking amount.'
      })
    }

    // 11. Get Razorpay credentials
    const { razorpay, keyId } = await getRazorpayInstance()

    // 12. Atomically claim identity document
    identityFileId = identityFile._id
    identityClaimToken = new mongoose.Types.ObjectId().toString()

    const identityCollection = mongoose.connection.db.collection(
      'identityDocuments.files'
    )

    const claimResult = await identityCollection.updateOne(
      {
        _id: identityFileId,
        'metadata.consumed': false,
        'metadata.claimToken': { $exists: false },
        'metadata.expiresAt': { $gt: new Date() },
        'metadata.guestEmail': guestEmail.trim().toLowerCase()
      },
      {
        $set: {
          'metadata.claimToken': identityClaimToken
        }
      }
    )

    if (claimResult.modifiedCount !== 1) {
      identityFileId = null
      identityClaimToken = null

      return res.status(409).json({
        success: false,
        message: 'Identity document is already in use. Please upload again.'
      })
    }

    // 13. Create Razorpay order
    const bookingId = `BN${Date.now()}`

    const order = await razorpay.orders.create({
    amount: Math.round(grandTotal * 100),
    currency: 'INR',
    receipt: bookingId,
    notes: {
      taxSnapshot: JSON.stringify({
        subtotal: Number(subtotal.toFixed(2)),
        taxAmount: Number(taxAmount.toFixed(2)),
        taxBreakdown
      })
    }
  })
   // 14. Do not create booking before successful payment

// 15. Send order details to frontend
return res.status(201).json({
  success: true,
  message: 'Razorpay order created successfully.',
  data: {
    bookingId,
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId,

    guestName: guestName.trim(),
    guestEmail: guestEmail.trim().toLowerCase(),
    guestPhone: guestPhone.trim(),

    subtotal,
    taxBreakdown,
    taxAmount,
    grandTotal,
    dailyPricing,
    selectedMeals: foodResult.selectedMeals,
    identityUploadId: identityFileId.toString(),
    identityClaimToken
  }
})
  } catch (error) {
    console.error('Create Razorpay Order Error:', error)

    // Release claim only if booking was not created
    if (identityFileId && identityClaimToken) {
      try {
        await mongoose.connection.db
          .collection('identityDocuments.files')
          .updateOne(
            {
              _id: identityFileId,
              'metadata.claimToken': identityClaimToken,
              'metadata.consumed': false
            },
            {
              $unset: {
                'metadata.claimToken': ''
              }
            }
          )
      } catch (releaseError) {
        console.error('Identity claim release error:', releaseError)
      }
    }

    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to create payment order.'
    })
  }
}

// Get all payment records for Admin
export const getAllPayments = async (req, res) => {
  try {
    const payments = await Booking.find({
      paymentStatus: { $in: ['Paid', 'Partially Paid', 'Refunded'] }
    })
      .select(
        'bookingId receiptNumber guest checkIn checkOut totalAmount currency paymentMethod razorpayPaymentId razorpayOrderId paymentStatus paymentDate narration createdAt'
      )
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean()

    const totalRevenue = payments
      .filter(payment => payment.paymentStatus === 'Paid')
      .reduce((sum, payment) => sum + Number(payment.totalAmount || 0), 0)

    const onlinePayments = payments.filter(
      payment => payment.paymentMethod === 'razorpay'
    )

    const offlinePayments = payments.filter(
      payment => ['cash', 'upi', 'bank-transfer', 'other'].includes(
        payment.paymentMethod
      )
    )

    return res.status(200).json({
      success: true,
      count: payments.length,
      summary: {
        totalRevenue,
        totalPayments: payments.length,
        onlineCount: onlinePayments.length,
        offlineCount: offlinePayments.length
      },
      data: payments
    })

  } catch (error) {
    console.error('Get Payments Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch payment records.'
    })
  }
}

// Update existing booking from admin dashboard
export const updateBooking = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      guestName,
      guestEmail,
      guestPhone,
      checkIn,
      checkOut,
      adults,
      children,
      totalAmount,
      adjustmentReason
    } = req.body;

    // Find existing booking
    const booking = await Booking.findById(id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.'
      });
    }

    // Only confirmed bookings can be edited
    if (!['Confirmed', 'Completed'].includes(booking.bookingStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Only confirmed or completed bookings can be edited.'
      });
    }

    // Required field validation
    if (
      !guestName?.trim() ||
      !guestEmail?.trim() ||
      !guestPhone?.trim() ||
      !checkIn ||
      !checkOut
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required booking details.'
      });
    }

    // Validate dates
    const startDate = new Date(`${checkIn}T00:00:00.000Z`);
    const endDate = new Date(`${checkOut}T00:00:00.000Z`);

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate.toISOString().slice(0, 10) !== checkIn ||
      endDate.toISOString().slice(0, 10) !== checkOut ||
      endDate <= startDate
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please select valid booking dates.'
      });
    }

    // Validate guest counts
    const adultCount = Number(adults);
    const childCount = Number(children);

    if (
      !Number.isInteger(adultCount) ||
      adultCount < 1 ||
      !Number.isInteger(childCount) ||
      childCount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid guest count.'
      });
    }

    // Validate amount
    const bookingAmount = Number(totalAmount);

    if (!Number.isFinite(bookingAmount) || bookingAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid booking amount.'
      });
    }

    // Check property occupancy
    const property = await Property.findById(booking.propertyId);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      });
    }

    if (adultCount + childCount > property.maxOccupancy) {
      return res.status(400).json({
        success: false,
        message: `Maximum occupancy is ${property.maxOccupancy} persons.`
      });
    }

    // Check manually blocked dates
    const blockedDate = await Availability.findOne({
      propertyId: booking.propertyId,
      date: {
        $gte: startDate,
        $lt: endDate
      },
      status: 'blocked'
    });

    if (blockedDate) {
      return res.status(409).json({
        success: false,
        message: 'These dates have already been booked or are temporarily held.'
      });
    }

    // Check other bookings, excluding current booking
    const existingBooking = await Booking.findOne({
      _id: { $ne: booking._id },
      propertyId: booking.propertyId,
      checkIn: { $lt: endDate },
      checkOut: { $gt: startDate },
      $or: [
        {
          bookingStatus: {
            $in: ['Confirmed', 'Completed']
          }
        },
        {
          bookingStatus: 'Pending',
          holdExpiresAt: { $gt: new Date() }
        }
      ]
    });

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'These dates have already been booked or are temporarily held.'
      });
    }

    
    // Calculate payment amounts
    const previousAmount = Number(booking.totalAmount || 0)
    const currentPaid = Number(booking.amountPaid || 0)

    // Prevent booking amount from going below the amount already paid
    if (bookingAmount < currentPaid) {
      return res.status(400).json({
        success: false,
        message: 'New booking amount cannot be less than the amount already paid.'
      })
    }

    const amountChanged = bookingAmount !== previousAmount

    // Adjustment reason is required when booking amount changes
    if (amountChanged && !adjustmentReason?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a reason for the amount adjustment.'
      })
    }

    const updatedDue = Number(
      Math.max(0, bookingAmount - currentPaid).toFixed(2)
    )

    const updatedPaymentStatus =
      updatedDue === 0
        ? 'Paid'
        : currentPaid > 0
          ? 'Partially Paid'
          : 'Pending'

    const updateData = {
      $set: {
        'guest.name': guestName.trim(),
        'guest.email': guestEmail.trim().toLowerCase(),
        'guest.phone': guestPhone.trim(),
        checkIn: startDate,
        checkOut: endDate,
        adults: adultCount,
        children: childCount,
        totalAmount: bookingAmount,
        amountPaid: currentPaid,
        dueAmount: updatedDue,
        paymentStatus: updatedPaymentStatus
      }
    }

    // Save amount adjustment history only when amount changes
    if (amountChanged) {
      updateData.$push = {
        amountAdjustments: {
          previousAmount,
          newAmount: bookingAmount,
          changeAmount: Number(
            (bookingAmount - previousAmount).toFixed(2)
          ),
          reason: adjustmentReason.trim(),
          adjustedAt: new Date()
        }
      }
    }

    const updatedBooking = await Booking.findByIdAndUpdate(
      booking._id,
      updateData,
      {
        new: true,
        runValidators: true
      }
    )
    return res.status(200).json({
      success: true,
      message: 'Booking updated successfully.',
      data: updatedBooking
    });

  } catch (error) {
    console.error('Update Booking Error:', error);

    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to update booking.'
    });
  }
};

// Extend checkout date for an existing booking
export const extendCheckout = async (req, res) => {
  try {
    const { id } = req.params
    const { newCheckOut, additionalAmount } = req.body

    const booking = await Booking.findById(id)

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.'
      })
    }

    if (!['Confirmed', 'Completed'].includes(booking.bookingStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Only confirmed or completed bookings can be extended.'
      })
    }

    if (!newCheckOut) {
      return res.status(400).json({
        success: false,
        message: 'Please select a new checkout date.'
      })
    }

    const oldCheckOut = new Date(booking.checkOut)
    const newEndDate = new Date(`${newCheckOut}T00:00:00.000Z`)

    if (
      Number.isNaN(newEndDate.getTime()) ||
      newEndDate.toISOString().slice(0, 10) !== newCheckOut ||
      newEndDate <= oldCheckOut
    ) {
      return res.status(400).json({
        success: false,
        message: 'New checkout date must be after the existing checkout date.'
      })
    }

    // Check manually blocked dates
    const blockedDates = await Availability.find({
      propertyId: booking.propertyId,
      date: {
        $gte: oldCheckOut,
        $lt: newEndDate
      },
      status: 'blocked'
    })

    if (blockedDates.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Selected date is not available. The date is blocked.'
      })
    }

   const existingBooking = await Booking.findOne({
    _id: { $ne: booking._id },
    propertyId: booking.propertyId,
    checkIn: { $lt: newEndDate },
    checkOut: { $gt: oldCheckOut },
    bookingStatus: 'Confirmed'
  })

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'Selected date is not available. Already booked.'
      })
    }

    // Calculate additional nights
    const addedNights = Math.round(
      (newEndDate.getTime() - oldCheckOut.getTime()) /
      (1000 * 60 * 60 * 24)
    )

    let additionalFarmhouseAmount = 0
    let updatedDailyPricing = [...(booking.dailyPricing || [])]

    if (booking.paymentMethod === 'razorpay') {
      // Online booking: Fetch rates from Pricing Management
      const extraDailyPricing = await calculateDailyPricing(
        booking.propertyId,
        oldCheckOut.toISOString().slice(0, 10),
        newCheckOut,
        booking.adults
      )

      additionalFarmhouseAmount = extraDailyPricing.reduce(
        (sum, day) => sum + Number(day.amount),
        0
      )

      updatedDailyPricing = [
        ...updatedDailyPricing,
        ...extraDailyPricing
      ]
    } else {
      // Offline booking: Admin enters additional farmhouse amount
      additionalFarmhouseAmount = Number(additionalAmount)

      if (
        !Number.isFinite(additionalFarmhouseAmount) ||
        additionalFarmhouseAmount <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid additional farmhouse amount.'
        })
      }
    }

    // Recalculate farmhouse amount and subtotal
    const updatedBaseAmount = Number(
      (
        Number(booking.baseAmount || 0) +
        additionalFarmhouseAmount
      ).toFixed(2)
    )
    const subtotal = Number(
      (
        updatedBaseAmount +
        Number(booking.foodTotal || 0)
      ).toFixed(2)
    )
   // Recalculate taxes using active tax settings
    const activeTaxes = await Tax.find({ active: true })
    
    const totalNights = Math.round(
      (newEndDate.getTime() -
        new Date(booking.checkIn).getTime()) /
      (1000 * 60 * 60 * 24)
    )
    
    // Create updated historical tax snapshot
    const savedTaxBreakdown = createTaxSnapshot(
      activeTaxes,
      subtotal,
      totalNights
    )
    
    const taxAmount = Number(
      savedTaxBreakdown.reduce(
        (sum, tax) => sum + Number(tax.amount || 0),
        0
      ).toFixed(2)
    )
    const updatedTotalAmount = Number(
      (subtotal + taxAmount).toFixed(2)
    )

    // Recalculate payment balance
    const amountPaid = Number(booking.amountPaid || 0)

    const dueAmount = Number(
      Math.max(0, updatedTotalAmount - amountPaid).toFixed(2)
    )

    const paymentStatus =
      dueAmount === 0
        ? 'Paid'
        : amountPaid > 0
          ? 'Partially Paid'
          : 'Pending'

    // Save extension history and update booking
    booking.checkoutExtensions.push({
      previousCheckOut: booking.checkOut,
      newCheckOut: newEndDate,
      addedNights,
      additionalAmount: additionalFarmhouseAmount,
      extendedAt: new Date()
    })

    booking.checkOut = newEndDate
    booking.dailyPricing = updatedDailyPricing
    booking.baseAmount = updatedBaseAmount
    booking.taxAmount = taxAmount
    booking.taxBreakdown = savedTaxBreakdown
    booking.totalAmount = updatedTotalAmount
    booking.amountPaid = amountPaid
    booking.dueAmount = dueAmount
    booking.paymentStatus = paymentStatus

    await booking.save()

    return res.status(200).json({
      success: true,
      message: 'Checkout date extended successfully.',
      data: booking
    })

  } catch (error) {
    console.error('Extend Checkout Error:', error)

    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to extend checkout date.'
    })
  }
}

// Add payment to an existing booking
export const addBookingPayment = async (req, res) => {
  try {
    const { id } = req.params

    const {
      amount,
      paymentDate,
      paymentMethod,
      transactionId = '',
      narration = ''
    } = req.body

    // Validate required fields
    if (
      amount === undefined ||
      amount === null ||
      amount === '' ||
      !paymentDate ||
      !paymentMethod
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide amount, payment date and payment method.'
      })
    }

    // Validate payment amount
    const paymentAmount = Number(amount)

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid payment amount.'
      })
    }

    // Validate payment method
    const allowedMethods = [
      'cash',
      'upi',
      'bank-transfer',
      'other'
    ]

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment method.'
      })
    }

    // Validate payment date
    const selectedPaymentDate = new Date(paymentDate)

    if (Number.isNaN(selectedPaymentDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid payment date.'
      })
    }

    if (selectedPaymentDate > new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Payment date cannot be in the future.'
      })
    }

    // Find booking
    const booking = await Booking.findById(id)

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.'
      })
    }

    // Only confirmed or completed bookings can receive payments
    if (!['Confirmed', 'Completed'].includes(booking.bookingStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Payment can only be added to confirmed or completed bookings.'
      })
    }

    const currentPaid = Number(booking.amountPaid || 0)
    const totalAmount = Number(booking.totalAmount || 0)
    const currentDue = Number(
      (totalAmount - currentPaid).toFixed(2)
    )

    if (currentDue <= 0) {
      return res.status(400).json({
        success: false,
        message: 'This booking is already fully paid.'
      })
    }

    if (paymentAmount > currentDue) {
      return res.status(400).json({
        success: false,
        message: `Payment cannot exceed the pending amount of ${currentDue}.`
      })
    }

    // Calculate updated payment amounts
    const updatedPaid = Number(
      (currentPaid + paymentAmount).toFixed(2)
    )

    const updatedDue = Number(
      (totalAmount - updatedPaid).toFixed(2)
    )

    const updatedPaymentStatus =
      updatedDue === 0 ? 'Paid' : 'Partially Paid'

    // Add payment entry without removing previous entries
    booking.payments.push({
      amount: paymentAmount,
      paymentDate: selectedPaymentDate,
      paymentMethod,
      transactionId: String(transactionId || '').trim(),
      narration: String(narration || '').trim()
    })

    booking.amountPaid = updatedPaid
    booking.dueAmount = updatedDue
    booking.paymentStatus = updatedPaymentStatus
    booking.paymentDate = selectedPaymentDate

    await booking.save()

    return res.status(200).json({
      success: true,
      message: 'Payment added successfully.',
      data: {
        bookingId: booking.bookingId,
        receiptNumber: booking.receiptNumber,
        totalAmount: booking.totalAmount,
        amountPaid: booking.amountPaid,
        dueAmount: booking.dueAmount,
        paymentStatus: booking.paymentStatus,
        payments: booking.payments
      }
    })

  } catch (error) {
    console.error('Add Booking Payment Error:', error)

    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to add payment.'
    })
  }
}

// Create offline booking from admin dashboard
export const createOfflineBooking = async (req, res) => {
  try {
    const {
      guestName,
      guestEmail,
      guestPhone,
      guestWhatsApp,
      guestAddress,
      guestCity,
      guestCountry,
      identityDocumentType,
      identityUploadId,
      checkIn,
      checkOut,
      adults,
      children,
      specialRequests,
      offlineFoodItems = [],
      paymentMethod,
      narration = '',
      totalAmount,
      amountPaid,
      paymentDate
    } = req.body

    const allowedPaymentMethods = [
      'cash',
      'upi',
      'bank-transfer',
      'other'
    ]

    // Required field validation
    if (
      !guestName?.trim() ||
      !guestEmail?.trim() ||
      !guestPhone?.trim() ||
      !checkIn ||
      !checkOut ||
      !paymentMethod ||
      totalAmount === undefined ||
      totalAmount === null ||
      totalAmount === '' ||
      amountPaid === undefined ||
      amountPaid === null ||
      amountPaid === '' ||
      !paymentDate
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required booking details.'
      })
    }

    // Payment method validation
    if (!allowedPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid offline payment method.'
      })
    }

    // Guest count validation
    const adultCount = Number(adults)
    const childCount = Number(children || 0)

    if (
      !Number.isInteger(adultCount) ||
      adultCount < 1 ||
      !Number.isInteger(childCount) ||
      childCount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid guest count.'
      })
    }

    // Validate offline food packages
    const allowedFoodPackages = [
      'Only Snacks and Dinner',
      'Breakfast, Snacks and Dinner',
      'All Meals'
    ]

    if (!Array.isArray(offlineFoodItems)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid food package selection.'
      })
    }

    const validOfflineFoodItems = offlineFoodItems.map(item => ({
      packageName: String(item.packageName || '').trim(),
      peopleCount: Number(item.peopleCount),
      amount: Number(item.amount)
    }))

    const hasInvalidFoodItem = validOfflineFoodItems.some(item =>
      !allowedFoodPackages.includes(item.packageName) ||
      !Number.isInteger(item.peopleCount) ||
      item.peopleCount < 1 ||
      !Number.isFinite(item.amount) ||
      item.amount <= 0
    )

    const hasDuplicatePackages =
      new Set(validOfflineFoodItems.map(item => item.packageName)).size !==
      validOfflineFoodItems.length

    if (hasInvalidFoodItem || hasDuplicatePackages) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid food package details and amounts.'
      })
    }

    // Calculate offline food total
    const foodTotal = Number(
      validOfflineFoodItems.reduce(
        (sum, item) => sum + item.amount,
        0
      ).toFixed(2)
    )

    // Validate farmhouse amount and calculate total booking amount
    const farmhouseAmount = Number(totalAmount)

    const bookingAmount = Number(
      (farmhouseAmount + foodTotal).toFixed(2)
    )

    const paidAmount = Number(amountPaid)

    if (
      !Number.isFinite(farmhouseAmount) ||
      farmhouseAmount <= 0 ||
      !Number.isFinite(bookingAmount) ||
      bookingAmount <= 0 ||
      !Number.isFinite(paidAmount) ||
      paidAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please enter valid payment amounts.'
      })
    }

    if (paidAmount > bookingAmount) {
      return res.status(400).json({
        success: false,
        message: 'Amount paid cannot be greater than amount to pay.'
      })
    }

    // Calculate due amount
    const finalAmount = Number(bookingAmount.toFixed(2))
    const finalPaidAmount = Number(paidAmount.toFixed(2))

    const dueAmount = Number(
      (finalAmount - finalPaidAmount).toFixed(2)
    )

    // Determine payment status
    const paymentStatus =
      dueAmount === 0 ? 'Paid' : 'Partially Paid'

    // Payment date validation
    if (isNaN(new Date(paymentDate).getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid payment date.'
      })
    }

    const selectedPaymentDate = new Date(paymentDate)

    if (selectedPaymentDate > new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Payment date cannot be in the future.'
      })
    }

    // Booking date validation
    const startDate = new Date(`${checkIn}T00:00:00.000Z`)
    const endDate = new Date(`${checkOut}T00:00:00.000Z`)

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate.toISOString().slice(0, 10) !== checkIn ||
      endDate.toISOString().slice(0, 10) !== checkOut ||
      endDate <= startDate
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please select valid booking dates.'
      })
    }

    // Find active property
    const property = await Property.findOne({
      isActive: true
    })

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    // Occupancy validation
    if (adultCount + childCount > property.maxOccupancy) {
      return res.status(400).json({
        success: false,
        message: `Maximum occupancy is ${property.maxOccupancy} persons.`
      })
    }

    // Check blocked dates
    const blockedDates = await Availability.find({
      propertyId: property._id,
      date: {
        $gte: startDate,
        $lt: endDate
      },
      isBlocked: true
    })

    if (blockedDates.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Selected dates are not available.'
      })
    }

    // Check existing bookings and active holds
    const existingBooking = await Booking.findOne({
      propertyId: property._id,
      checkIn: { $lt: endDate },
      checkOut: { $gt: startDate },
      $or: [
        {
          bookingStatus: {
            $in: ['Confirmed', 'Completed']
          }
        },
        {
          bookingStatus: 'Pending',
          holdExpiresAt: { $gt: new Date() }
        }
      ]
    })

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'These dates have already been booked or are temporarily held.'
      })
    }

    // Create payment entry only when an amount is received
    const paymentEntries = finalPaidAmount > 0
      ? [{
          amount: finalPaidAmount,
          paymentDate: selectedPaymentDate,
          paymentMethod,
          narration: String(narration || '').trim()
        }]
      : []

    // Validate uploaded identity document
    if (
      !identityUploadId ||
      !mongoose.Types.ObjectId.isValid(identityUploadId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please upload the guest identity document first.'
      })
    }

    const identityCollection = mongoose.connection.db.collection(
      'identityDocuments.files'
    )

    const identityFile = await identityCollection.findOne({
      _id: new mongoose.Types.ObjectId(identityUploadId),
      'metadata.consumed': false,
      'metadata.claimToken': { $exists: false },
      'metadata.expiresAt': { $gt: new Date() },
      'metadata.guestEmail': guestEmail.trim().toLowerCase()
    })

    if (!identityFile) {
      return res.status(400).json({
        success: false,
        message: 'Identity document is invalid or expired. Please upload again.'
      })
    }

    // Create offline booking
    const booking = await Booking.create({
      bookingId: `BN${Date.now()}`,
      receiptNumber: generateReceiptNumber(),
      propertyId: property._id,

      paymentMethod,
      narration: String(narration || '').trim(),
      currency: 'INR',

      guest: {
        name: guestName.trim(),
        email: guestEmail.trim().toLowerCase(),
        phone: guestPhone.trim(),
        whatsapp: guestWhatsApp?.trim() || '',
        address: guestAddress || '',
        city: guestCity || '',
        country: guestCountry || 'India'
      },

      checkIn: startDate,
      checkOut: endDate,

      dailyPricing: [],

      adults: adultCount,
      children: childCount,

      selectedMeals: [],
      offlineFoodItems: validOfflineFoodItems,
      foodTotal,

      specialRequests: specialRequests || '',

      identityDocument: {
        documentType: identityFile.metadata.documentType,
        fileName: identityFile.filename,
        storageKey: identityFile._id.toString(),
        mimeType: identityFile.metadata.originalMimeType || 'application/pdf',
        uploadedAt: identityFile.metadata.uploadedAt || new Date()
      },

      baseAmount: Number(farmhouseAmount.toFixed(2)),
      taxAmount: 0,
      taxBreakdown: [],
      totalAmount: finalAmount,

      amountPaid: finalPaidAmount,
      dueAmount,
      payments: paymentEntries,

      paymentStatus,
      bookingStatus: 'Confirmed',
      paymentDate: selectedPaymentDate,

      holdExpiresAt: null
    })

    return res.status(201).json({
      success: true,
      message: 'Offline booking created successfully.',
      data: {
        bookingId: booking.bookingId,
        receiptNumber: booking.receiptNumber,

        bookingStatus: booking.bookingStatus,
        paymentStatus: booking.paymentStatus,

        paymentMethod: booking.paymentMethod,
        narration: booking.narration,

        guest: booking.guest,
        identityDocument: booking.identityDocument,

        checkIn: booking.checkIn,
        checkOut: booking.checkOut,

        adults: booking.adults,
        children: booking.children,

        baseAmount: booking.baseAmount,
        taxAmount: booking.taxAmount,
        totalAmount: booking.totalAmount,

        amountPaid: booking.amountPaid,
        dueAmount: booking.dueAmount,
        payments: booking.payments,

        paymentDate: booking.paymentDate
      }
    })

  } catch (error) {
    console.error('Offline Booking Error:', error)

    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to create offline booking.'
    })
  }
}

export const verifyPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      bookingId,
      identityUploadId,
      identityClaimToken,
      guestName,
      guestEmail,
      guestPhone,
      guestWhatsApp,
      guestAddress,
      guestCity,
      guestCountry,
      checkIn,
      checkOut,
      adults,
      children,
      selectedMeals,
      dailyPricing,
      taxAmount,
      specialRequests
    } = req.body

    // 1. Check required details
    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature ||
      !bookingId ||
      !identityUploadId ||
      !identityClaimToken ||
      !guestName ||
      !guestEmail ||
      !guestPhone ||
      !checkIn ||
      !checkOut ||
      !Array.isArray(dailyPricing)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Required booking details are missing.'
      })
    }

    // 2. Check if booking already exists
    const existingBooking = await Booking.findOne({
      razorpayOrderId: razorpay_order_id
    })

    if (existingBooking) {
      if (
        existingBooking.paymentStatus === 'Paid' &&
        existingBooking.razorpayPaymentId === razorpay_payment_id
      ) {
        return res.status(200).json({
          success: true,
          message: 'Booking already confirmed.',
          data: {
            bookingId: existingBooking.bookingId,
            receiptNumber: existingBooking.receiptNumber,
            bookingStatus: existingBooking.bookingStatus,
            paymentStatus: existingBooking.paymentStatus,
            totalAmount: existingBooking.totalAmount,
            paymentId: existingBooking.razorpayPaymentId,
            paymentDate: existingBooking.paymentDate
          }
        })
      }

      return res.status(409).json({
        success: false,
        message: 'This order has already been processed.'
      })
    }

    // 3. Verify Razorpay signature
    const { razorpay } = await getRazorpayInstance()

    const settings = await PaymentSettings.findOne({
      provider: 'razorpay'
    })

    if (!settings?.encryptedKeySecret) {
      throw new Error('Razorpay credentials not configured.')
    }

    const keySecret = decryptSecret(settings.encryptedKeySecret)

    const generatedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex')

    const received = Buffer.from(razorpay_signature, 'hex')
    const expected = Buffer.from(generatedSignature, 'hex')

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Payment verification failed.'
      })
    }

    // 4. Confirm payment directly with Razorpay
    const order = await razorpay.orders.fetch(razorpay_order_id)
    const payment = await razorpay.payments.fetch(razorpay_payment_id)

    if (
      order.receipt !== bookingId ||
      payment.order_id !== razorpay_order_id ||
      payment.status !== 'captured' ||
      order.status !== 'paid' ||
      Number(payment.amount) !== Number(order.amount) ||
      payment.currency !== order.currency
    ) {
      return res.status(400).json({
        success: false,
        message: 'Payment is not successfully captured.'
      })
    }

    // 5. Get property
    const property = await Property.findOne({ isActive: true })

    if (!property) {
      throw new Error('Property not found.')
    }

    // 6. Get identity document
    const identityCollection = mongoose.connection.db.collection(
      'identityDocuments.files'
    )

    const identityFile = await identityCollection.findOne({
      _id: new mongoose.Types.ObjectId(identityUploadId),
      'metadata.claimToken': identityClaimToken,
      'metadata.consumed': false
    })

    if (!identityFile) {
      throw new Error('Identity document not found.')
    }

    // 7. Get complete food details from database
    const foodResult = await calculateFoodTotal(selectedMeals || [])

    // 8. Prepare booking amounts and restore original tax snapshot
    const totalAmount = Number(order.amount) / 100
    
    let savedTaxSnapshot
    
    try {
      savedTaxSnapshot = JSON.parse(order.notes?.taxSnapshot || '')
    } catch (error) {
      throw new Error('Tax snapshot not found or invalid for this order.')
    }
    
    if (
      !savedTaxSnapshot ||
      !Array.isArray(savedTaxSnapshot.taxBreakdown)
    ) {
      throw new Error('Invalid tax snapshot.')
    }
    
    const bookingSubtotal = Number(savedTaxSnapshot.subtotal)
    const finalTaxAmount = Number(savedTaxSnapshot.taxAmount)
    const savedTaxBreakdown = savedTaxSnapshot.taxBreakdown
    
    const calculatedTaxTotal = Number(
      savedTaxBreakdown.reduce(
        (sum, tax) => sum + Number(tax.amount || 0),
        0
      ).toFixed(2)
    )
    
    if (
      !Number.isFinite(bookingSubtotal) ||
      !Number.isFinite(finalTaxAmount) ||
      bookingSubtotal < 0 ||
      finalTaxAmount < 0 ||
      Math.abs(calculatedTaxTotal - finalTaxAmount) > 0.01 ||
      Math.abs(bookingSubtotal + finalTaxAmount - totalAmount) > 0.01
    ) {
      throw new Error('Tax snapshot does not match the Razorpay order amount.')
    }

    const startDate = new Date(`${checkIn}T00:00:00.000Z`)
    const endDate = new Date(`${checkOut}T00:00:00.000Z`)

    // 9. Create booking only after successful payment
    const booking = await Booking.create({
      bookingId,
      receiptNumber: generateReceiptNumber(),
      propertyId: property._id,

      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,

      paymentMethod: 'razorpay',
      currency: order.currency,

      guest: {
        name: guestName.trim(),
        email: guestEmail.trim().toLowerCase(),
        phone: guestPhone.trim(),
        whatsapp: guestWhatsApp?.trim() || '',
        address: guestAddress || '',
        city: guestCity || '',
        country: guestCountry || 'India'
      },

      checkIn: startDate,
      checkOut: endDate,

      adults: Number(adults),
      children: Number(children || 0),

      dailyPricing,

      selectedMeals: foodResult.selectedMeals,

      specialRequests: specialRequests || '',

      identityDocument: {
        documentType: identityFile.metadata.documentType,
        fileName: identityFile.filename,
        storageKey: identityFile._id.toString(),
        mimeType: identityFile.contentType || 'application/pdf',
        uploadedAt: identityFile.metadata.uploadedAt || new Date()
      },
      baseAmount: Number(
        dailyPricing.reduce(
          (sum, day) => sum + Number(day.amount || 0),
          0
        ).toFixed(2)
      ),
      foodTotal: Number(foodResult.foodTotal || 0),
      taxAmount: finalTaxAmount,
      taxBreakdown: savedTaxBreakdown,
      totalAmount,
      
      amountPaid: totalAmount,
      dueAmount: 0,
      
      paymentStatus: 'Paid',
      bookingStatus: 'Confirmed',

      paymentDate: payment.created_at
        ? new Date(payment.created_at * 1000)
        : new Date(),
            payments: [
        {
          amount: totalAmount,
          paymentDate: payment.created_at
            ? new Date(payment.created_at * 1000)
            : new Date(),
          paymentMethod: 'razorpay',
          transactionId: razorpay_payment_id,
          narration: 'Online payment through Razorpay'
        }
      ],
      holdExpiresAt: null
    })

    // 10. Mark identity document as consumed
    await identityCollection.updateOne(
      {
        _id: identityFile._id,
        'metadata.claimToken': identityClaimToken
      },
      {
        $set: {
          'metadata.consumed': true,
          'metadata.consumedAt': new Date()
        },
        $unset: {
          'metadata.claimToken': ''
        }
      }
    )

    // 11. Send success response
    return res.status(201).json({
      success: true,
      message: 'Payment successful. Booking confirmed.',
      data: {
        bookingId: booking.bookingId,
        receiptNumber: booking.receiptNumber,
        bookingStatus: booking.bookingStatus,
        paymentStatus: booking.paymentStatus,
        totalAmount: booking.totalAmount,
        paymentId: booking.razorpayPaymentId,
        paymentDate: booking.paymentDate,
        createdAt: booking.createdAt
      }
    })

  } catch (error) {
    console.error('Verify Razorpay Payment Error:', error)

    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to confirm booking.'
    })
  }
}

export const handleRazorpayWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature']

    if (!signature || !Buffer.isBuffer(req.body)) {
      return res.status(400).send('Invalid webhook request.')
    }

    const settings = await PaymentSettings.findOne({
      provider: 'razorpay'
    })

    if (!settings?.encryptedWebhookSecret) {
      return res.status(500).send('Webhook secret is not configured.')
    }

    const webhookSecret = decryptSecret(
      settings.encryptedWebhookSecret
    )

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(req.body)
      .digest('hex')

    const received = Buffer.from(signature, 'hex')
    const expected = Buffer.from(expectedSignature, 'hex')

    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.status(400).send('Invalid webhook signature.')
    }

    const event = JSON.parse(req.body.toString('utf8'))

    // Handle successful payment event
    if (event.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity

      if (!payment?.order_id || !payment?.id) {
        return res.status(400).send('Payment details missing.')
      }

      const booking = await Booking.findOne({
        razorpayOrderId: payment.order_id
      })

      if (!booking) {
        return res.status(200).send('Booking not found. Event acknowledged.')
      }

      const expectedAmount = Math.round(
        Number(booking.totalAmount) * 100
      )

      if (
        Number(payment.amount) !== expectedAmount ||
        payment.currency !== booking.currency
      ) {
        console.error('Webhook payment amount mismatch:', booking.bookingId)
        return res.status(400).send('Payment details mismatch.')
      }

      // Do not confirm an expired or cancelled booking automatically.
      if (
        booking.bookingStatus !== 'Pending' ||
        !booking.holdExpiresAt ||
        booking.holdExpiresAt <= new Date()
      ) {
        console.error(
          'Captured payment needs manual review:',
          booking.bookingId
        )

        return res.status(200).send(
          'Payment received but booking requires manual review.'
        )
      }

      await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          bookingStatus: 'Pending',
          paymentStatus: 'Pending',
          holdExpiresAt: { $gt: new Date() }
        },
        {
          $set: {
            razorpayPaymentId: payment.id,
            paymentStatus: 'Paid',
            bookingStatus: 'Confirmed',
            paymentDate: new Date(),
            holdExpiresAt: null
          }
        }
      )
    }

    return res.status(200).send('Webhook processed.')
  } catch (error) {
    console.error('Razorpay Webhook Error:', error)
    return res.status(500).send('Webhook processing failed.')
  }
}


// Get booking details for receipt
export const getBookingReceipt = async (req, res) => {
  try {
    const { id } = req.params

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Booking ID is required.'
      })
    }

    // Find booking by MongoDB ID or Booking ID
    let booking

    if (mongoose.Types.ObjectId.isValid(id)) {
      booking = await Booking.findById(id).lean()
    } else {
      booking = await Booking.findOne({
        bookingId: id
      }).lean()
    }

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.'
      })
    }

    // Get property details
    const property = await Property.findById(
      booking.propertyId
    ).select(
      'name address city state country pincode contactNumber email checkInTime checkOutTime termsAndConditions cancellationPolicy bookingRefundPolicy'
    ).lean()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property details not found.'
      })
    }

    // Calculate total nights
    const checkIn = new Date(booking.checkIn)
    const checkOut = new Date(booking.checkOut)

    const nights = Math.round(
      (Date.UTC(
        checkOut.getUTCFullYear(),
        checkOut.getUTCMonth(),
        checkOut.getUTCDate()
      ) - Date.UTC(
        checkIn.getUTCFullYear(),
        checkIn.getUTCMonth(),
        checkIn.getUTCDate()
      )) / (1000 * 60 * 60 * 24)
    )

    // Prepare receipt data
    const receiptData = {
      receiptNumber: booking.receiptNumber || '',
      bookingId: booking.bookingId,

      property,

      guest: booking.guest,

      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      nights,

      adults: booking.adults,
      children: booking.children,

      paymentMethod: booking.paymentMethod,
      paymentDate: booking.paymentDate,
      narration: booking.narration || '',

      dailyPricing: booking.dailyPricing || [],

      selectedMeals: booking.selectedMeals || [],
      offlineFoodItems: booking.offlineFoodItems || [],

      baseAmount: Number(booking.baseAmount || 0),
      foodTotal: Number(booking.foodTotal || 0),

      taxAmount: Number(booking.taxAmount || 0),
      taxBreakdown: booking.taxBreakdown || [],

      amountAdjustments: booking.amountAdjustments || [],
      checkoutExtensions: booking.checkoutExtensions || [],

      totalAmount: Number(booking.totalAmount || 0),
      amountPaid: Number(booking.amountPaid || 0),
      dueAmount: Number(booking.dueAmount || 0),

      payments: booking.payments || [],

      paymentStatus: booking.paymentStatus,
      bookingStatus: booking.bookingStatus,

      currency: booking.currency || 'INR',

      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt
    }

    return res.status(200).json({
      success: true,
      message: 'Receipt details fetched successfully.',
      data: receiptData
    })

  } catch (error) {
    console.error('Get Booking Receipt Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch receipt details.'
    })
  }
}

