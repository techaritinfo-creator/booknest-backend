import express from 'express'
import authMiddleware from '../middleware/authMiddleware.js'

const router = express.Router()

// Get all bookings (Admin)
router.get('/', authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Bookings route working',
    data: []
  })
})

export default router
