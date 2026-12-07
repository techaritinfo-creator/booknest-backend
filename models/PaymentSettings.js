
import mongoose from 'mongoose'

const paymentSettingsSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      default: 'razorpay',
      unique: true
    },

    keyId: {
      type: String,
      default: ''
    },

    encryptedKeySecret: {
      type: String,
      default: ''
    },
    encryptedWebhookSecret: {
      type: String,
      default: ''
    },

    mode: {
      type: String,
      enum: ['test', 'live'],
      default: 'test'
    },

    isEnabled: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
)

const PaymentSettings = mongoose.model(
  'PaymentSettings',
  paymentSettingsSchema
)

export default PaymentSettings
