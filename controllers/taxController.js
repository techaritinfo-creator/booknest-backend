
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

// Get Active Taxes (Public Booking Form)
export const getActiveTaxes = async (req, res) => {
  try {
    const taxes = await Tax.find({ active: true })
      .sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      count: taxes.length,
      data: taxes
    })
  } catch (error) {
    console.error('Get Active Taxes Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch active taxes.'
    })
  }
}

// Create Tax
export const createTax = async (req, res) => {
  try {
    const { name, description, value, unit, active } = req.body

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Tax name is required.'
      })
    }

    const taxValue = Number(value)

    if (value === undefined || value === '' || !Number.isFinite(taxValue) || taxValue < 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid tax value.'
      })
    }

    if (!['Percentage', 'Fixed Amount'].includes(unit)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid tax unit.'
      })
    }

    if (unit === 'Percentage' && taxValue > 100) {
      return res.status(400).json({
        success: false,
        message: 'Percentage tax cannot exceed 100.'
      })
    }

    const tax = await Tax.create({
      name: name.trim(),
      description: description || '',
      value: taxValue,
      unit,
      active: active ?? true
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
    const { name, description, value, unit, active } = req.body

    const updateData = {}

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Tax name is required.'
        })
      }
      updateData.name = name.trim()
    }

    if (description !== undefined) {
      updateData.description = description
    }

    if (value !== undefined) {
      const taxValue = Number(value)

      if (!Number.isFinite(taxValue) || taxValue < 0) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid tax value.'
        })
      }

      updateData.value = taxValue
    }

    if (unit !== undefined) {
      if (!['Percentage', 'Fixed Amount'].includes(unit)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid tax unit.'
        })
      }
      updateData.unit = unit
    }

    if (active !== undefined) {
      updateData.active = active
    }

    // Validate percentage against the effective unit and value
    const existingTax = await Tax.findById(req.params.id)

    if (!existingTax) {
      return res.status(404).json({
        success: false,
        message: 'Tax not found.'
      })
    }

    const finalUnit = updateData.unit ?? existingTax.unit
    const finalValue = updateData.value ?? existingTax.value

    if (finalUnit === 'Percentage' && finalValue > 100) {
      return res.status(400).json({
        success: false,
        message: 'Percentage tax cannot exceed 100.'
      })
    }

    const tax = await Tax.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    )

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
