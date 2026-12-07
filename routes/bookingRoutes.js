import express from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import { getAllBookings, createBooking, createOrder} from '../controllers/bookingController.js'

const router = express.Router()

// Get all bookings (Admin)
router.get('/', authMiddleware, getAllBookings)
router.post('/calculate-price', createBooking)
router.post('/create-order', createOrder)

export default router
