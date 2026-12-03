import Property from '../models/Property.js'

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
    const property = await Property.findOneAndUpdate(
      {},
      req.body,
      {
        new: true,
        runValidators: true
      }
    )

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      })
    }

    res.status(200).json({
      success: true,
      message: 'Property updated successfully',
      data: property
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}
