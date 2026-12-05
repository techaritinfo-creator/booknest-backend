
import express from 'express'

import {
  getAllItems,
  createItem,
  updateItem,
  deleteItem
} from '../controllers/additionalItemController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Get all items
router.get('/', authMiddleware, getAllItems)

// Create item
router.post('/', authMiddleware, createItem)

// Update item
router.put('/:id', authMiddleware, updateItem)

// Delete item
router.delete('/:id', authMiddleware, deleteItem)

export default router
