
import crypto from 'crypto'

const getEncryptionKey = () => {
  const key = process.env.PAYMENT_SECRET_ENCRYPTION_KEY

  if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
    throw new Error(
      'PAYMENT_SECRET_ENCRYPTION_KEY must be a 64-character hexadecimal key.'
    )
  }

  return Buffer.from(key, 'hex')
}

export const encryptSecret = (plainText) => {
  const iv = crypto.randomBytes(12)

  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    iv
  )

  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final()
  ])

  const authTag = cipher.getAuthTag()

  return [
    iv.toString('hex'),
    authTag.toString('hex'),
    encrypted.toString('hex')
  ].join(':')
}

export const decryptSecret = (encryptedText) => {
  const [ivHex, authTagHex, encryptedHex] = encryptedText.split(':')

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  )

  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'))

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final()
  ])

  return decrypted.toString('utf8')
}
