
import Property from '../models/Property.js'
import Pricing from '../models/Pricing.js'

// Create Property
export const createProperty = async (req, res) => {
  try {
    const existingProperty = await Property.findOne()

    if (existingProperty) {
      return res.status(400).json({
        success: false,
        message: 'Property already exists. Please update the existing property.'
      })
    }

    const property = await Property.create(req.body)

    res.status(201).json({
      success: true,
      message: 'Property created successfully',
      data: property
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Get Property
export const getProperty = async (req, res) => {
  try {
    const property = await Property.findOne()

    res.status(200).json({
      success: true,
      data: property
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Update Property
export const updateProperty = async (req, res) => {
  try {
    const existingProperty = await Property.findOne()

    if (!existingProperty) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      })
    }

    const oldBaseOccupancy = Number(existingProperty.baseOccupancy)
    const oldBasePrice = Number(existingProperty.basePrice)

    const newBaseOccupancy = Number(
      req.body.baseOccupancy ?? oldBaseOccupancy
    )

    const newBasePrice = Number(
      req.body.basePrice ?? oldBasePrice
    )

    const basePricingChanged =
      oldBaseOccupancy !== newBaseOccupancy ||
      oldBasePrice !== newBasePrice

    const property = await Property.findByIdAndUpdate(
      existingProperty._id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    )

    // Reset old date-wise prices within the new Base Occupancy.
    // Prices above Base Occupancy remain unchanged.
    if (basePricingChanged) {
      const pricingRecords = await Pricing.find({
        propertyId: property._id,
        pricingType: { $in: ['bulk', 'special'] }
      })

      for (const record of pricingRecords) {
        if (!record.prices) continue

        for (let person = 1; person <= newBaseOccupancy; person++) {
          record.prices.delete(String(person))
        }

        await record.save()
      }
    }

    res.status(200).json({
      success: true,
      message: basePricingChanged
        ? 'Property updated and Base Occupancy prices reset successfully.'
        : 'Property updated successfully',
      data: property
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}
