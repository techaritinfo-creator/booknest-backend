import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import dotenv from 'dotenv'
import connectDB from './config/db.js'
import { startBookingCleanup } from './utils/bookingCleanup.js'

import adminAuthRoutes from './routes/adminAuthRoutes.js'
import propertyRoutes from './routes/propertyRoutes.js'
import pricingRoutes from './routes/pricingRoutes.js'
import availabilityRoutes from './routes/availabilityRoutes.js'
import bookingRoutes from './routes/bookingRoutes.js'
import { handleRazorpayWebhook } from './controllers/bookingController.js'
import paymentSettingsRoutes from './routes/paymentSettingsRoutes.js'
import taxRoutes from './routes/taxRoutes.js'
import additionalItemRoutes from './routes/additionalItemRoutes.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 5000

app.use(helmet())
// Razorpay Webhook - Must be before express.json()
app.post(
  '/api/bookings/razorpay-webhook',
  express.raw({ type: 'application/json' }),
  handleRazorpayWebhook
)

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}))

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(morgan('dev'))

// Health Check
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'BookNest Backend is running!'
  })
})

// API Routes
app.use('/api/admin', adminAuthRoutes)
app.use('/api/property', propertyRoutes)
app.use('/api/pricing', pricingRoutes)
app.use('/api/availability', availabilityRoutes)
app.use('/api/bookings', bookingRoutes)
app.use('/api/payment-settings', paymentSettingsRoutes)
app.use('/api/taxes', taxRoutes)
app.use('/api/additional-items', additionalItemRoutes)

// Server
const startServer = async () => {
  await connectDB()

  // Start expired booking cleanup scheduler
  startBookingCleanup()

  app.listen(PORT, () => {
    console.log(`BookNest server running on port ${PORT}`)
  })
}

startServer()
