import Availability from '../models/Availability.js'
import Property from '../models/Property.js'
import Booking from '../models/Booking.js'

// Get Availability for a Date Range
export const getAvailability = async (req, res) => {
  try {
    const { startDate, endDate } = req.query

    if (!startDate || !endDate || endDate < startDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid date range.'
      })
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const start = new Date(`${startDate}T00:00:00.000Z`)
    const end = new Date(`${endDate}T00:00:00.000Z`)

    const [blockedDates, bookings] = await Promise.all([
      Availability.find({
        propertyId: property._id,
        date: { $gte: start, $lte: end },
        status: 'blocked'
      }),

     Booking.find({
      propertyId: property._id,
      checkIn: { $lte: end },
      checkOut: { $gt: start },
      $or: [
        {
          bookingStatus: { $in: ['Confirmed', 'Completed'] }
        },
        {
          bookingStatus: 'Pending',
          holdExpiresAt: { $gt: new Date() }
        }
      ]
    })
    .select(`
      bookingId
      receiptNumber
      propertyId
      guest
      checkIn
      checkOut
      adults
      children
      selectedMeals
      specialRequests
      baseAmount
      taxAmount
      totalAmount
      paymentStatus
      paymentMethod
      paymentDate
      currency
      bookingStatus
      holdExpiresAt
    `)
    .lean()
    ])

    res.status(200).json({
      success: true,
      data: {
        blockedDates,
        bookings
      }
    })
  } catch (error) {
    console.error('Get Availability Error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to fetch availability.',
      error: error.message
    })
  }
}


// Block a Date Range
export const blockDates = async (req, res) => {
  try {
    const { startDate, endDate, reason } = req.body

    if (!startDate || !endDate || endDate < startDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid date range.'
      })
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const start = new Date(`${startDate}T00:00:00.000Z`)
    const end = new Date(`${endDate}T00:00:00.000Z`)

    // Confirmed bookings cannot be manually blocked.
    const overlappingBooking = await Booking.findOne({
    propertyId: property._id,
    checkIn: { $lte: end },
    checkOut: { $gt: start },
    $or: [
      {
        bookingStatus: { $in: ['Confirmed', 'Completed'] }
      },
      {
        bookingStatus: 'Pending',
        holdExpiresAt: { $gt: new Date() }
      }
    ]
  })

    if (overlappingBooking) {
      return res.status(409).json({
        success: false,
        message: 'This date range contains a confirmed booking and cannot be blocked.'
      })
    }

    const operations = []

    for (
      let date = new Date(start);
      date <= end;
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      operations.push({
        updateOne: {
          filter: {
            propertyId: property._id,
            date: new Date(date)
          },
          update: {
            $set: {
              status: 'blocked',
              reason: reason || 'Blocked by admin',
              blockedBy: 'admin'
            }
          },
          upsert: true
        }
      })
    }

    if (operations.length) {
      await Availability.bulkWrite(operations)
    }

    res.status(200).json({
      success: true,
      message: 'Selected dates blocked successfully.'
    })
  } catch (error) {
    console.error('Block Dates Error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to block dates.',
      error: error.message
    })
  }
}


// Unblock a Date Range

// Unblock a Date Range
export const unblockDates = async (req, res) => {
  try {
    const { startDate, endDate } = req.body

    if (!startDate || !endDate || endDate < startDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid date range.'
      })
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const start = new Date(`${startDate}T00:00:00.000Z`)
    const end = new Date(`${endDate}T00:00:00.000Z`)

    // Check whether any selected date overlaps an active booking.
    const overlappingBooking = await Booking.findOne({
      propertyId: property._id,
      checkIn: { $lte: end },
      checkOut: { $gt: start },
      $or: [
        {
          bookingStatus: { $in: ['Confirmed', 'Completed'] }
        },
        {
          bookingStatus: 'Pending',
          holdExpiresAt: { $gt: new Date() }
        }
      ]
    })

    if (overlappingBooking) {
      return res.status(409).json({
        success: false,
        message: 'This date range contains a booked date and cannot be unblocked.'
      })
    }

    // Delete only manually blocked dates.
    const result = await Availability.deleteMany({
      propertyId: property._id,
      date: { $gte: start, $lte: end },
      status: 'blocked'
    })

    res.status(200).json({
      success: true,
      message: 'Selected dates are now available.',
      unblockedCount: result.deletedCount
    })

  } catch (error) {
    console.error('Unblock Dates Error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to unblock dates.',
      error: error.message
    })
  }
}
// Check Availability for Customer Booking
export const checkBookingAvailability = async (req, res) => {
  try {
    const { checkIn, checkOut } = req.body

    if (!checkIn || !checkOut || checkOut <= checkIn) {
      return res.status(400).json({
        success: false,
        available: false,
        message: 'Please select valid check-in and check-out dates.'
      })
    }

    const start = new Date(`${checkIn}T00:00:00.000Z`)
    const end = new Date(`${checkOut}T00:00:00.000Z`)

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start.toISOString().slice(0, 10) !== checkIn ||
      end.toISOString().slice(0, 10) !== checkOut
    ) {
      return res.status(400).json({
        success: false,
        available: false,
        message: 'Invalid booking dates.'
      })
    }

    const property = await Property.findOne({ isActive: true })

    if (!property) {
      return res.status(404).json({
        success: false,
        available: false,
        message: 'Property not found.'
      })
    }

    const [blockedDate, overlappingBooking] = await Promise.all([
      Availability.findOne({
        propertyId: property._id,
        date: { $gte: start, $lt: end },
        status: 'blocked'
      }),

     Booking.findOne({
      propertyId: property._id,
      checkIn: { $lt: end },
      checkOut: { $gt: start },
      $or: [
        {
          bookingStatus: { $in: ['Confirmed', 'Completed'] }
        },
        {
          bookingStatus: 'Pending',
          holdExpiresAt: { $gt: new Date() }
        }
      ]
    })
    ])

    if (blockedDate || overlappingBooking) {
      return res.status(200).json({
        success: true,
        available: false,
        message: 'Sorry, the farmhouse is not available for the selected dates.'
      })
    }

    return res.status(200).json({
      success: true,
      available: true,
      message: 'Booking available for selected dates.'
    })

  } catch (error) {
    console.error('Check Booking Availability Error:', error)

    return res.status(500).json({
      success: false,
      available: false,
      message: 'Unable to check availability.'
    })
  }
}
