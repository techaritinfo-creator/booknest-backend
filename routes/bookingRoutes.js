import express from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import { getAllBookings } from '../controllers/bookingController.js'

const router = express.Router()

// Get all bookings (Admin)
router.get('/', authMiddleware, getAllBookings)

export default router
