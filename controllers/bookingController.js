import Booking from '../models/Booking.js'

// Get all bookings for Admin
export const getAllBookings = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .sort({ createdAt: -1 })

    res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings
    })
  } catch (error) {
    console.error('Get Bookings Error:', error)

    res.status(500).json({
      success: false,
      message: 'Failed to fetch bookings',
      error: error.message
    })
  }
}
