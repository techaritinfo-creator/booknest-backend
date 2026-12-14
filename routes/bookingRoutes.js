import express from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import {
  getAllBookings,
  createBooking,
  createOrder,
  createDirectBooking,
  createOfflineBooking,
  verifyPayment,
  updateBooking
} from '../controllers/bookingController.js'
const router = express.Router()

// Get all bookings (Admin)
router.get('/', authMiddleware, getAllBookings)
router.put('/:id', authMiddleware, updateBooking)
router.post('/calculate-price', createBooking)
router.post('/create-order', createOrder)
router.post('/create-direct', createDirectBooking)
router.post('/create-offline', authMiddleware, createOfflineBooking)
router.post('/verify-payment', verifyPayment)

export default router
