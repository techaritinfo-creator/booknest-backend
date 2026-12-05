
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

const getDateRange = (startDate, endDate) => {
  const dates = []
  const start = new Date(`${startDate}T00:00:00.000Z`)
  const end = new Date(`${endDate}T00:00:00.000Z`)

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end
  ) return null

  for (
    let date = new Date(start);
    date <= end;
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    dates.push(date.toISOString().slice(0, 10))
  }

  return dates
}

const getDay = date => {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay()
  return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][day]
}

const getPriceMap = (rates, day) => {
  return Object.fromEntries(
    rates.map(row => [String(row.persons), Number(row[day])])
  )
}

const updateCalendarPrices = (
  calendarPrices,
  date,
  prices,
  pricingType
) => {
  let dateEntry = calendarPrices.find(item => item.date === date)

  if (!dateEntry) {
    dateEntry = { date, rates: [] }
    calendarPrices.push(dateEntry)
  }

  Object.entries(prices).forEach(([person, amount]) => {
    const existingRate = dateEntry.rates.find(
      rate => Number(rate.persons) === Number(person)
    )

    if (existingRate) {
      existingRate.amount = Number(amount)
      existingRate.pricingType = pricingType
    } else {
      dateEntry.rates.push({
        persons: Number(person),
        amount: Number(amount),
        pricingType
      })
    }
  })
}

const getPricingDocument = async propertyId => {
  let pricing = await Pricing.findOne({ propertyId })

  if (!pricing) {
    pricing = await Pricing.create({
      propertyId,
      standardRates: [],
      calendarPrices: []
    })
  }

  return pricing
}

const validateRates = (rates, maxOccupancy) => {
  if (!Array.isArray(rates) || rates.length !== maxOccupancy) {
    return false
  }

  return rates.every((row, index) =>
    Number(row.persons) === index + 1 &&
    DAYS.every(day =>
      row[day] !== '' &&
      row[day] !== null &&
      row[day] !== undefined &&
      Number.isFinite(Number(row[day])) &&
      Number(row[day]) >= 0
    )
  )
}

// Save Standard Pricing
export const savePricing = async (req, res) => {
  try {
    const { pricingType, rates } = req.body

    if (pricingType !== 'standard') {
      return res.status(400).json({
        success: false,
        message: 'Only standard pricing is supported.'
      })
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    if (!validateRates(rates, property.maxOccupancy)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter valid prices for all person categories.'
      })
    }

    const pricing = await getPricingDocument(property._id)

    pricing.standardRates = rates

    const today = new Date()
    const start = new Date(Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate()
    ))

    const end = new Date(Date.UTC(
      start.getUTCFullYear() + 1,
      start.getUTCMonth(),
      start.getUTCDate()
    ))

    for (
      let date = new Date(start);
      date <= end;
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      const dateKey = date.toISOString().slice(0, 10)
      const day = getDay(dateKey)
      const prices = getPriceMap(rates, day)

      updateCalendarPrices(
        pricing.calendarPrices,
        dateKey,
        prices,
        'standard'
      )
    }

    await pricing.save()

    res.status(200).json({
      success: true,
      message: 'Standard pricing saved successfully.',
      data: pricing
    })
  } catch (error) {
    console.error('Save Standard Pricing Error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to save standard pricing.',
      error: error.message
    })
  }
}

// Save Bulk Weekday Pricing
export const saveBulkPricing = async (req, res) => {
  try {
    const { startDate, endDate, selectedDays, prices } = req.body

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    if (
      !startDate ||
      !endDate ||
      !Array.isArray(selectedDays) ||
      !selectedDays.length ||
      selectedDays.some(day => !DAYS.includes(day))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid dates and weekdays.'
      })
    }

    const dates = getDateRange(startDate, endDate)

    if (!dates) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date range.'
      })
    }

    const entries = Object.entries(prices || {}).filter(
      ([, price]) => price !== '' && price !== null && price !== undefined
    )

    if (!entries.length) {
      return res.status(400).json({
        success: false,
        message: 'Please enter at least one price.'
      })
    }

    for (const [person, price] of entries) {
      if (
        !Number.isInteger(Number(person)) ||
        Number(person) < 1 ||
        Number(person) > property.maxOccupancy ||
        !Number.isFinite(Number(price)) ||
        Number(price) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid person category or price.'
        })
      }
    }

    const pricing = await getPricingDocument(property._id)

    dates.forEach(date => {
      if (selectedDays.includes(getDay(date))) {
        updateCalendarPrices(
          pricing.calendarPrices,
          date,
          Object.fromEntries(entries),
          'bulk'
        )
      }
    })

    await pricing.save()

    res.status(200).json({
      success: true,
      message: 'Bulk pricing updated successfully.',
      data: pricing
    })
  } catch (error) {
    console.error('Bulk Pricing Error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to save bulk pricing.',
      error: error.message
    })
  }
}

// Save Special Date Pricing
export const saveSpecialPricing = async (req, res) => {
  try {
    const { specialDate, prices } = req.body

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    if (!specialDate) {
      return res.status(400).json({
        success: false,
        message: 'Please select a special date.'
      })
    }

    const entries = Object.entries(prices || {})

    if (!entries.length) {
      return res.status(400).json({
        success: false,
        message: 'Please provide prices.'
      })
    }

    for (const [person, price] of entries) {
      if (
        !Number.isInteger(Number(person)) ||
        Number(person) < 1 ||
        Number(person) > property.maxOccupancy ||
        price === '' ||
        price === null ||
        !Number.isFinite(Number(price)) ||
        Number(price) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid price for ${person} persons.`
        })
      }
    }

    const pricing = await getPricingDocument(property._id)

    updateCalendarPrices(
      pricing.calendarPrices,
      specialDate,
      Object.fromEntries(entries),
      'special'
    )

    await pricing.save()

    res.status(200).json({
      success: true,
      message: 'Special date pricing updated successfully.',
      data: pricing
    })
  } catch (error) {
    console.error('Special Pricing Error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to save special pricing.',
      error: error.message
    })
  }
}

// Get Pricing
export const getPricing = async (req, res) => {
  try {
    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const pricing = await Pricing.findOne({
      propertyId: property._id
    })

    res.status(200).json({
      success: true,
      data: pricing
    })
  } catch (error) {
    console.error('Get Pricing Error:', error)
    res.status(500).json({
      success: false,
      message: 'Unable to fetch pricing.',
      error: error.message
    })
  }
}
