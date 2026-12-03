import express from 'express'

import {
  savePricing,
  saveBulkPricing,
  saveSpecialPricing,
  getPricing
} from '../controllers/pricingController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Standard and Peak Pricing
router.post('/', authMiddleware, savePricing)

// Bulk Weekday Pricing
router.post('/bulk', authMiddleware, saveBulkPricing)

// Special Date Pricing
router.post('/special', authMiddleware, saveSpecialPricing)

// Get Pricing
router.get('/', getPricing)

export default router
