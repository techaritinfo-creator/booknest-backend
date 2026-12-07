
import PaymentSettings from '../models/PaymentSettings.js'
import { encryptSecret } from '../utils/secretCrypto.js'

// Get Razorpay Settings
export const getPaymentSettings = async (req, res) => {
  try {
    const settings = await PaymentSettings.findOne({
      provider: 'razorpay'
    })

    return res.status(200).json({
      success: true,
      data: {
        keyId: settings?.keyId || '',
        mode: settings?.mode || 'test',
        isEnabled: settings?.isEnabled || false,
        hasSecret: Boolean(settings?.encryptedKeySecret)
      }
    })
  } catch (error) {
    console.error('Get Payment Settings Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch payment settings.'
    })
  }
}

// Update Razorpay Settings
export const updatePaymentSettings = async (req, res) => {
  try {
    const {
      keyId,
      keySecret,
      webhookSecret,
      mode,
      isEnabled
    } = req.body

    if (!['test', 'live'].includes(mode)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid Razorpay payment mode.'
      })
    }

    if (typeof keyId !== 'string' || !keyId.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Razorpay Key ID is required.'
      })
    }

    const settings = await PaymentSettings.findOne({
      provider: 'razorpay'
    })

    const updateData = {
      keyId: keyId.trim(),
      mode,
      isEnabled: Boolean(isEnabled)
    }

    // Update Secret only when a new Secret is provided
    if (typeof keySecret === 'string' && keySecret.trim()) {
      updateData.encryptedKeySecret = encryptSecret(
        keySecret.trim())
    }
    if (typeof webhookSecret === 'string' && webhookSecret.trim()) {
      updateData.encryptedWebhookSecret = encryptSecret(webhookSecret.trim())
    }

    const finalSecret =
      updateData.encryptedKeySecret ||
      settings?.encryptedKeySecret

    if (updateData.isEnabled && !finalSecret) {
      return res.status(400).json({
        success: false,
        message: 'Razorpay Secret Key is required to enable payments.'
      })
    }

    const updatedSettings = await PaymentSettings.findOneAndUpdate(
      { provider: 'razorpay' },
      { $set: updateData },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true
      }
    )

    return res.status(200).json({
      success: true,
      message: 'Payment settings updated successfully.',
      data: {
        keyId: updatedSettings.keyId,
        mode: updatedSettings.mode,
        isEnabled: updatedSettings.isEnabled,
        hasSecret: Boolean(updatedSettings.encryptedKeySecret)
      }
    })
  } catch (error) {
    console.error('Update Payment Settings Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to update payment settings.'
    })
  }
}
