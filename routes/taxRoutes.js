
import express from 'express'

import {
  getAllTaxes,
  createTax,
  updateTax,
  deleteTax
} from '../controllers/taxController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Admin: Get all taxes
router.get('/', authMiddleware, getAllTaxes)

// Admin: Create tax
router.post('/', authMiddleware, createTax)

// Admin: Update tax
router.put('/:id', authMiddleware, updateTax)

// Admin: Delete tax
router.delete('/:id', authMiddleware, deleteTax)

export default router
