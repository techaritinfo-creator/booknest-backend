
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

// Validate person-wise prices
const validatePrices = (prices, maxOccupancy) => {
  if (!prices || typeof prices !== 'object') return false

  return Array.from({ length: maxOccupancy }, (_, index) => {
    const value = prices[index + 1]

    return value !== undefined &&
      value !== '' &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0
  }).every(Boolean)
}

// Save Standard or Peak Pricing
export const savePricing = async (req, res) => {
  try {
    const { pricingType, planName, startDate, endDate, rates } = req.body

    if (!['standard', 'peak'].includes(pricingType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pricing type.'
      })
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    if (!Array.isArray(rates) || rates.length !== property.maxOccupancy) {
      return res.status(400).json({
        success: false,
        message: `Pricing must contain exactly ${property.maxOccupancy} person categories.`
      })
    }

   const validRates = rates.every((row, index) =>
    Number(row.persons) === index + 1 &&
    DAYS.every(day =>
      row[day] !== '' &&
      row[day] !== undefined &&
      row[day] !== null &&
      Number.isFinite(Number(row[day])) &&
      Number(row[day]) > 0
    )
  )

    if (!validRates) {
      return res.status(400).json({
        success: false,
        message: 'Please enter valid prices for all categories.'
      })
    }

    if (
      pricingType === 'peak' &&
      (!startDate || !endDate || endDate < startDate)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid peak pricing date range.'
      })
    }

    const pricing = await Pricing.findOneAndUpdate(
      {
        propertyId: property._id,
        pricingType
      },
      {
        propertyId: property._id,
        pricingType,
        planName: planName || (
          pricingType === 'standard'
            ? 'Standard Pricing'
            : 'Peak Season Pricing'
        ),
        startDate: pricingType === 'peak' ? startDate : null,
        endDate: pricingType === 'peak' ? endDate : null,
        rates
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true
      }
    )

    res.status(200).json({
      success: true,
      message: 'Pricing saved successfully.',
      data: pricing
    })
  } catch (error) {
    console.error('Save Pricing Error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to save pricing.',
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
      endDate < startDate ||
      !Array.isArray(selectedDays) ||
      selectedDays.length === 0 ||
      selectedDays.some(day => !DAYS.includes(day))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid dates and weekdays.'
      })
    }

    // Keep only person categories with an entered price
    const enteredPrices = Object.entries(prices || {}).filter(
      ([, price]) => price !== '' && price !== null && price !== undefined
    )

    if (enteredPrices.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter at least one person category price.'
      })
    }

    // Validate only the entered person categories
    for (const [person, price] of enteredPrices) {
      const personCount = Number(person)
      const numericPrice = Number(price)

      if (
        !Number.isInteger(personCount) ||
        personCount < 1 ||
        personCount > property.maxOccupancy ||
        !Number.isFinite(numericPrice) ||
        numericPrice < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please enter valid prices for selected person categories.'
        })
      }
    }

    const bulkRates = Object.fromEntries(
      enteredPrices.map(([person, price]) => [
        person,
        Number(price)
      ])
    )

    const query = {
      propertyId: property._id,
      pricingType: 'bulk',
      startDate: new Date(startDate),
      endDate: new Date(endDate)
    }

    // Find existing bulk pricing for the same date range
    const existingPricing = await Pricing.findOne(query)

    // Preserve previously saved person category prices
    const existingPrices = existingPricing
      ? Object.fromEntries(existingPricing.prices)
      : {}

    const mergedPrices = {
      ...existingPrices,
      ...bulkRates
    }

    const pricing = await Pricing.findOneAndUpdate(
      query,
      {
        $set: {
          propertyId: property._id,
          pricingType: 'bulk',
          planName: 'Bulk Weekday Pricing',
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          selectedDays,
          prices: mergedPrices
        }
      },
      {
        new: true,
        upsert: true,
        runValidators: true
      }
    )

    res.status(200).json({
      success: true,
      message: 'Bulk weekday pricing saved successfully.',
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

    if (!prices || typeof prices !== 'object' || Array.isArray(prices)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid prices.'
      })
    }

    // Validate only the person categories being updated.
    const entries = Object.entries(prices)

    if (!entries.length) {
      return res.status(400).json({
        success: false,
        message: 'No person category prices provided.'
      })
    }

    for (const [person, price] of entries) {
      const personNumber = Number(person)

      if (
        !Number.isInteger(personNumber) ||
        personNumber < 1 ||
        personNumber > property.maxOccupancy ||
        price === '' ||
        price === null ||
        price === undefined ||
        !Number.isFinite(Number(price)) ||
        Number(price) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid price for ${person} person category.`
        })
      }
    }

    const selectedDate = new Date(`${specialDate}T00:00:00.000Z`)

    if (Number.isNaN(selectedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid special date.'
      })
    }

    // Preserve existing person category prices.
    const existingPricing = await Pricing.findOne({
      propertyId: property._id,
      pricingType: 'special',
      specialDate: selectedDate
    })

    const mergedPrices = {
      ...(existingPricing?.prices
        ? Object.fromEntries(existingPricing.prices)
        : {}),
      ...Object.fromEntries(
        entries.map(([person, price]) => [
          person,
          Number(price)
        ])
      )
    }

    const pricing = await Pricing.findOneAndUpdate(
      {
        propertyId: property._id,
        pricingType: 'special',
        specialDate: selectedDate
      },
      {
        propertyId: property._id,
        pricingType: 'special',
        planName: 'Special Date Pricing',
        specialDate: selectedDate,
        prices: mergedPrices
      },
      {
        new: true,
        upsert: true,
        runValidators: true
      }
    )

    res.status(200).json({
      success: true,
      message: 'Special date pricing saved successfully.',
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
    const { pricingType } = req.query

    const allowedTypes = ['standard', 'peak', 'bulk', 'special']

    if (pricingType && !allowedTypes.includes(pricingType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pricing type.'
      })
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    const filter = { propertyId: property._id }

    if (pricingType) {
      filter.pricingType = pricingType
    }

    const pricing = await Pricing.find(filter).sort({ createdAt: 1 })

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
