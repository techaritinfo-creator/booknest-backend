
import Razorpay from 'razorpay'
import PaymentSettings from '../models/PaymentSettings.js'
import { decryptSecret } from './secretCrypto.js'

const getRazorpayClient = async () => {
  const settings = await PaymentSettings.findOne({
    provider: 'razorpay'
  })

  if (!settings || !settings.isEnabled) {
    throw new Error('Razorpay payment gateway is not enabled.')
  }

  if (!settings.keyId || !settings.encryptedKeySecret) {
    throw new Error('Razorpay credentials are not configured.')
  }

  const keySecret = decryptSecret(
    settings.encryptedKeySecret
  )

  return {
    instance: new Razorpay({
      key_id: settings.keyId,
      key_secret: keySecret
    }),
    keyId: settings.keyId,
    mode: settings.mode
  }
}

export default getRazorpayClient
