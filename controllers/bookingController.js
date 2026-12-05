
import Booking from '../models/Booking.js'
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'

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
      children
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

    const totalPersons = adultCount + childCount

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

    const baseAmount = dailyPricing.reduce(
      (total, item) => total + item.amount,
      0
    )

    return res.status(200).json({
      success: true,
      message: 'Pricing calculated successfully.',
      data: {
        dailyPricing,
        baseAmount,
        totalPersons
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
