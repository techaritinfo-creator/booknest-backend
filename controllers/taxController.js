
import Tax from '../models/Tax.js'

// Get All Taxes
export const getAllTaxes = async (req, res) => {
  try {
    const taxes = await Tax.find().sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      count: taxes.length,
      data: taxes
    })
  } catch (error) {
    console.error('Get Taxes Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch taxes.'
    })
  }
}

// Create Tax
export const createTax = async (req, res) => {
  try {
    const { name, percentage, description, isActive } = req.body

    if (!name || percentage === undefined || percentage === '') {
      return res.status(400).json({
        success: false,
        message: 'Tax name and percentage are required.'
      })
    }

    const taxPercentage = Number(percentage)

    if (
      !Number.isFinite(taxPercentage) ||
      taxPercentage < 0 ||
      taxPercentage > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Tax percentage must be between 0 and 100.'
      })
    }

    const tax = await Tax.create({
      name: name.trim(),
      percentage: taxPercentage,
      description: description || '',
      isActive: isActive ?? true
    })

    return res.status(201).json({
      success: true,
      message: 'Tax created successfully.',
      data: tax
    })
  } catch (error) {
    console.error('Create Tax Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create tax.'
    })
  }
}

// Update Tax
export const updateTax = async (req, res) => {
  try {
    const { name, percentage, description, isActive } = req.body

    const updateData = {}

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Tax name cannot be empty.'
        })
      }
      updateData.name = name.trim()
    }

    if (percentage !== undefined) {
      const taxPercentage = Number(percentage)

      if (
        !Number.isFinite(taxPercentage) ||
        taxPercentage < 0 ||
        taxPercentage > 100
      ) {
        return res.status(400).json({
          success: false,
          message: 'Tax percentage must be between 0 and 100.'
        })
      }

      updateData.percentage = taxPercentage
    }

    if (description !== undefined) {
      updateData.description = description
    }

    if (isActive !== undefined) {
      updateData.isActive = Boolean(isActive)
    }

    const tax = await Tax.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    )

    if (!tax) {
      return res.status(404).json({
        success: false,
        message: 'Tax not found.'
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Tax updated successfully.',
      data: tax
    })
  } catch (error) {
    console.error('Update Tax Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update tax.'
    })
  }
}

// Delete Tax
export const deleteTax = async (req, res) => {
  try {
    const tax = await Tax.findByIdAndDelete(req.params.id)

    if (!tax) {
      return res.status(404).json({
        success: false,
        message: 'Tax not found.'
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Tax deleted successfully.'
    })
  } catch (error) {
    console.error('Delete Tax Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to delete tax.'
    })
  }
}
