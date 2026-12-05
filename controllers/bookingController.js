import Booking from '../models/Booking.js'
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'

// Get saved price for a person category
const getPriceFromRecord = (record, persons, day) => {
  if (record.pricingType === 'standard' || record.pricingType === 'peak') {
    const rate = record.rates?.find(
      row => Number(row.persons) === Number(persons)
    )

    return Number(rate?.[day] || 0)
  }

  const prices = record.prices

  if (prices instanceof Map) {
    return Number(prices.get(String(persons)) || 0)
  }

  return Number(prices?.[String(persons)] || 0)
}

// Calculate daily farmhouse pricing
const calculateDailyPricing = async (
  propertyId,
  checkIn,
  checkOut,
  persons
) => {
  const pricingRecords = await Pricing.find({ propertyId })

  const dailyPricing = []

  const startDate = new Date(`${checkIn}T00:00:00.000Z`)
  const endDate = new Date(`${checkOut}T00:00:00.000Z`)

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate >= endDate
  ) {
    throw new Error('Please select valid check-in and check-out dates.')
  }

  const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

  for (
    let currentDate = new Date(startDate);
    currentDate < endDate;
    currentDate.setUTCDate(currentDate.getUTCDate() + 1)
  ) {
    const dateKey = currentDate.toISOString().slice(0, 10)
    const day = dayNames[currentDate.getUTCDay()]

    const matchingRecords = pricingRecords.filter(record => {
      if (record.pricingType === 'special') {
        return (
          record.specialDate &&
          new Date(record.specialDate).toISOString().slice(0, 10) === dateKey
        )
      }

      if (!record.startDate || !record.endDate) return false

      const start = new Date(record.startDate).toISOString().slice(0, 10)
      const end = new Date(record.endDate).toISOString().slice(0, 10)

      if (dateKey < start || dateKey > end) return false

      if (record.pricingType === 'bulk') {
        return record.selectedDays?.includes(day)
      }

      return true
    })

    const priority = ['special', 'peak', 'bulk', 'standard']

    let selectedRecord = null
    let amount = 0

    for (const type of priority) {
      const record = matchingRecords
        .filter(item => item.pricingType === type)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .find(item => getPriceFromRecord(item, persons, day) > 0)

      if (record) {
        selectedRecord = record
        amount = getPriceFromRecord(record, persons, day)
        break
      }
    }

    if (!selectedRecord || amount <= 0) {
      throw new Error(
        `Pricing not available for ${dateKey} for ${persons} persons. Please contact us.`
      )
    }

    dailyPricing.push({
      date: new Date(`${dateKey}T00:00:00.000Z`),
      persons: Number(persons),
      amount,
      pricingType: selectedRecord.pricingType
    })
  }

  return dailyPricing
}

// Create New Booking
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
      selectedMeals,
      specialRequests
    } = req.body

    if (!guestName || !guestEmail || !guestPhone || !checkIn || !checkOut) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required booking details.'
      })
    }

    const property = await Property.findOne({ isActive: true })

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const totalPersons = Number(adults || 0) + Number(children || 0)

    if (
      totalPersons < 1 ||
      totalPersons > property.maxOccupancy
    ) {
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

    res.status(200).json({
      success: true,
      message: 'Pricing calculated successfully.',
      data: {
        dailyPricing,
        baseAmount,
        totalPersons
      }
    })

  } catch (error) {
    console.error('Create Booking Error:', error)

    res.status(400).json({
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
