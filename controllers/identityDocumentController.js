
import crypto from 'crypto'
import { Readable } from 'stream'
import { getGridFSBucket } from '../config/db.js'

const ALGORITHM = 'aes-256-gcm'

const encryptDocument = (buffer) => {
  const key = Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY, 'hex')

  if (key.length !== 32) {
    throw new Error('IDENTITY_ENCRYPTION_KEY must be a 32-byte hex key')
  }

  const iv = crypto.randomBytes(12)

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  const encrypted = Buffer.concat([
    cipher.update(buffer),
    cipher.final()
  ])

  return {
    encrypted,
    iv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex')
  }
}

export const uploadIdentityDocument = async (req, res) => {
  try {
    const { documentType } = req.body

    const allowedTypes = ['aadhaar', 'passport', 'voter-id']

    if (!allowedTypes.includes(documentType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid document type'
      })
    }

    const { encrypted, iv, authTag } = encryptDocument(req.file.buffer)

    const bucket = getGridFSBucket()

    const uploadStream = bucket.openUploadStream(
      `identity-${crypto.randomUUID()}.enc`,
      {
        contentType: 'application/octet-stream',
        metadata: {
          documentType,
          iv,
          authTag,
          originalMimeType: 'application/pdf',
          uploadedAt: new Date(),
          consumed: false
        }
      }
    )

    Readable.from(encrypted).pipe(uploadStream)

    uploadStream.on('error', (error) => {
      console.error('Identity document upload error:', error)

      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: 'Document upload failed'
        })
      }
    })

    uploadStream.on('finish', () => {
      res.status(201).json({
        success: true,
        message: 'Identity document uploaded successfully',
        uploadId: uploadStream.id.toString()
      })
    })
  } catch (error) {
    console.error('Identity document error:', error)

    res.status(500).json({
      success: false,
      message: 'Unable to upload identity document'
    })
  }
}
