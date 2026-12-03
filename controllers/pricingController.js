
import Pricing from '../models/Pricing.js'
import Property from '../models/Property.js'

// Save or Update Pricing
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
        message: 'Property not found. Please setup property first.'
      })
    }

    if (!Array.isArray(rates) || rates.length !== property.maxOccupancy) {
      return res.status(400).json({
        success: false,
        message: `Pricing must contain exactly ${property.maxOccupancy} person categories.`
      })
    }

    const validPersons = rates.every((row, index) => {
      return Number(row.persons) === index + 1 &&
        ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
          .every(day =>
            row[day] !== '' &&
            row[day] !== undefined &&
            Number.isFinite(Number(row[day])) &&
            Number(row[day]) >= 0
          )
    })

    if (!validPersons) {
      return res.status(400).json({
        success: false,
        message: 'Please enter valid prices for all person categories.'
      })
    }

    if (pricingType === 'peak') {
      if (!startDate || !endDate || endDate < startDate) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid peak pricing date range.'
        })
      }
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

// Get Pricing
export const getPricing = async (req, res) => {
  try {
    const { pricingType } = req.query

    const filter = {}

    if (pricingType) {
      if (!['standard', 'peak'].includes(pricingType)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pricing type.'
        })
      }

      filter.pricingType = pricingType
    }

    const property = await Property.findOne()

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found.'
      })
    }

    filter.propertyId = property._id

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
