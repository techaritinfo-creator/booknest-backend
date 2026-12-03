import express from 'express'

import {
  getAvailability,
  blockDates,
  unblockDates
} from '../controllers/availabilityController.js'

import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Get availability calendar data
router.get('/', getAvailability)

// Block dates (Admin only)
router.post('/block', authMiddleware, blockDates)

// Unblock dates (Admin only)
router.post('/unblock', authMiddleware, unblockDates)

export default router
