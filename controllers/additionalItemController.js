
import AdditionalItem from '../models/AdditionalItem.js'

// GET ALL ITEMS
export const getAllItems = async (req, res) => {
  try {
    const items = await AdditionalItem.find().sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items
    })
  } catch (error) {
    console.error('Get Additional Items Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch additional items.'
    })
  }
}

// GET ACTIVE FOOD PACKAGES (Public Booking Form)
export const getActiveItems = async (req, res) => {
  try {
    const items = await AdditionalItem.find({
      type: 'meal',
      active: true
    }).sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items
    })
  } catch (error) {
    console.error('Get Active Food Packages Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch active food packages.'
    })
  }
}


// CREATE ITEM
export const createItem = async (req, res) => {
  try {
    const { name, description, price, type, image, active } = req.body

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Item name is required.'
      })
    }

    if (!description || !description.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Item description is required.'
      })
    }

    const itemPrice = Number(price)

    if (price === undefined || price === '' || !Number.isFinite(itemPrice) || itemPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid item price.'
      })
    }

    if (!['meal', 'service'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid item type.'
      })
    }

    const item = await AdditionalItem.create({
      name: name.trim(),
      description: description.trim(),
      price: itemPrice,
      type,
      image: image || '',
      active: active ?? true
    })

    return res.status(201).json({
      success: true,
      message: 'Item created successfully.',
      data: item
    })
  } catch (error) {
    console.error('Create Additional Item Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create item.'
    })
  }
}

// UPDATE ITEM
export const updateItem = async (req, res) => {
  try {
    const { name, description, price, type, image, active } = req.body

    const updateData = {}

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Item name is required.'
        })
      }
      updateData.name = name.trim()
    }

    if (description !== undefined) {
      if (typeof description !== 'string' || !description.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Item description is required.'
        })
      }
      updateData.description = description.trim()
    }

    if (price !== undefined) {
      const itemPrice = Number(price)

      if (price === '' || !Number.isFinite(itemPrice) || itemPrice < 0) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid item price.'
        })
      }

      updateData.price = itemPrice
    }

    if (type !== undefined) {
      if (!['meal', 'service'].includes(type)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid item type.'
        })
      }
      updateData.type = type
    }

    if (image !== undefined) {
      updateData.image = image
    }

    if (active !== undefined) {
      updateData.active = active
    }

    const item = await AdditionalItem.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    )

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Item not found.'
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Item updated successfully.',
      data: item
    })
  } catch (error) {
    console.error('Update Additional Item Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update item.'
    })
  }
}

// DELETE ITEM
export const deleteItem = async (req, res) => {
  try {
    const item = await AdditionalItem.findByIdAndDelete(req.params.id)

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Item not found.'
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Item deleted successfully.'
    })
  } catch (error) {
    console.error('Delete Additional Item Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to delete item.'
    })
  }
}
