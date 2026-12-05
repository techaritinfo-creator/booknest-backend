import express from 'express'

import {
  getAvailability,
  checkBookingAvailability,
  blockDates,
  unblockDates
} from '../controllers/availabilityController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Get availability calendar data
router.get('/', getAvailability)

// Block dates (Admin only)
router.post('/block', authMiddleware, blockDates)
// Customer booking availability check
router.post('/check', checkBookingAvailability)

// Unblock dates (Admin only)
router.post('/unblock', authMiddleware, unblockDates)

export default router
