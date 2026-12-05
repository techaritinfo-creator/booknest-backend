
import express from 'express'

import {
  getAllItems,
  getActiveItems,
  createItem,
  updateItem,
  deleteItem
} from '../controllers/additionalItemController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Public: Active food packages for booking form
router.get('/active', getActiveItems)

// Admin: Get all items
router.get('/', authMiddleware, getAllItems)

// Admin: Create item
router.post('/', authMiddleware, createItem)

// Admin: Update item
router.put('/:id', authMiddleware, updateItem)

// Admin: Delete item
router.delete('/:id', authMiddleware, deleteItem)

export default router
