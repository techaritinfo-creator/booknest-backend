import express from 'express'
import authMiddleware from '../middleware/authMiddleware.js'
import {
  getAllBookings,
  getAllPayments,
  createBooking,
  createOrder,
  createOfflineBooking,
  verifyPayment,
  updateBooking,
  addBookingPayment,
  extendCheckout,
  getBookingReceipt
} from '../controllers/bookingController.js'
import uploadIdentityPDF from '../middleware/identityUpload.js'
import { uploadIdentityDocument } from '../controllers/identityDocumentController.js'
const router = express.Router()

// Get all bookings (Admin)
router.get('/', authMiddleware, getAllBookings)
router.get('/payments', authMiddleware, getAllPayments)
router.get('/:id/receipt', authMiddleware, getBookingReceipt)
router.put('/:id', authMiddleware, updateBooking)
router.post('/:id/add-payment', authMiddleware, addBookingPayment)
router.post('/:id/extend-checkout', authMiddleware, extendCheckout)
router.post('/calculate-price', createBooking)
router.post('/create-order', createOrder)
router.post('/create-offline', authMiddleware, createOfflineBooking)
router.post('/verify-payment', verifyPayment)
router.post('/upload-identity',uploadIdentityPDF,uploadIdentityDocument)
router.post('/upload-identity-offline',authMiddleware,uploadIdentityPDF,uploadIdentityDocument)

export default router
