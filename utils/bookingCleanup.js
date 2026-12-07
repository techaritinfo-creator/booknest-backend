import cron from 'node-cron'
import Booking from '../models/Booking.js'

export const startBookingCleanup = () => {
  // Run every minute
  cron.schedule('* * * * *', async () => {
    try {
      const result = await Booking.updateMany(
        {
          bookingStatus: 'Pending',
          paymentStatus: 'Pending',
          holdExpiresAt: { $lte: new Date() }
        },
        {
          $set: {
            bookingStatus: 'Cancelled',
            paymentStatus: 'Failed',
            holdExpiresAt: null
          }
        }
      )

      if (result.modifiedCount > 0) {
        console.log(
          `Booking Cleanup: ${result.modifiedCount} expired booking(s) released.`
        )
      }
    } catch (error) {
      console.error('Booking Cleanup Error:', error)
    }
  })

  console.log('Booking cleanup scheduler started.')
}
