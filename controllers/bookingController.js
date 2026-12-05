
import Booking from '../models/Booking.js'
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'
import AdditionalItem from '../models/AdditionalItem.js'
import Tax from '../models/Tax.js'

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

// Calculate active taxes day-wise
const calculateTaxes = (dailyPricing, foodTotal, nights) => {
  const activeTaxes = arguments
  return activeTaxes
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

    // Allocate one-time food charge evenly across nights
    const dailyFoodAmount = foodResult.foodTotal / nights

    let totalTax = 0

    const dailyBreakdown = dailyPricing.map(day => {
      const dailySubtotal = day.amount + dailyFoodAmount

      const dailyTaxes = activeTaxes.map(tax => {
        const taxValue = Number(tax.value)

        const amount = tax.unit === 'Percentage'
          ? dailySubtotal * taxValue / 100
          : taxValue

        return {
          taxId: tax._id,
          name: tax.name,
          unit: tax.unit,
          value: taxValue,
          amount: Number(amount.toFixed(2))
        }
      })

      const dailyTaxTotal = dailyTaxes.reduce(
        (sum, tax) => sum + tax.amount,
        0
      )

      totalTax += dailyTaxTotal

      return {
        date: day.date,
        farmhouseAmount: day.amount,
        foodAmount: Number(dailyFoodAmount.toFixed(2)),
        subtotal: Number(dailySubtotal.toFixed(2)),
        taxes: dailyTaxes,
        taxAmount: Number(dailyTaxTotal.toFixed(2)),
        total: Number((dailySubtotal + dailyTaxTotal).toFixed(2))
      }
    })

    const subtotal = baseAmount + foodResult.foodTotal
    const taxAmount = Number(totalTax.toFixed(2))
    const grandTotal = Number((subtotal + taxAmount).toFixed(2))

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
        taxBreakdown: activeTaxes.map(tax => {
          const amount = dailyBreakdown.reduce(
            (sum, day) => {
              const matchingTax = day.taxes.find(
                item => item.taxId.toString() === tax._id.toString()
              )
              return sum + (matchingTax?.amount || 0)
            },
            0
          )

          return {
            taxId: tax._id,
            name: tax.name,
            unit: tax.unit,
            value: tax.value,
            amount: Number(amount.toFixed(2))
          }
        }),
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
    const bookings = await Booking.find().sort({ createdAt: -1 })

    res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings
    })
  } catch (error) {
    console.error('Get Bookings Error:', error)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch bookings',
      error: error.message
    })
  }
}
