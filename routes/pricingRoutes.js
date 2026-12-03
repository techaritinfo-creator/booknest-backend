import express from 'express'

import {
  savePricing,
  getPricing
} from '../controllers/pricingController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Admin: Save or update pricing
router.post('/', authMiddleware, savePricing)

// Fetch pricing
router.get('/', getPricing)

export default router
