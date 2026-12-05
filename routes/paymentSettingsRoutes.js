
import express from 'express'

import {
  getPaymentSettings,
  updatePaymentSettings
} from '../controllers/paymentSettingsController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Admin: Get Razorpay Settings
router.get('/', authMiddleware, getPaymentSettings)

// Admin: Update Razorpay Settings
router.put('/', authMiddleware, updatePaymentSettings)

export default router
