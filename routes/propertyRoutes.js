import express from 'express'

import {
  createProperty,
  getProperty,
  updateProperty
} from '../controllers/propertyController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Public: Booking engine can fetch property details
router.get('/', getProperty)

// Admin only: Create and update property
router.post('/', authMiddleware, createProperty)
router.put('/', authMiddleware, updateProperty)

export default router
