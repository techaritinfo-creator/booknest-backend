
import multer from 'multer'

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024 // Maximum 5 MB
  },

  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF documents are allowed'))
    }

    cb(null, true)
  }
})

const uploadIdentityPDF = (req, res, next) => {
  upload.single('identityDocument')(req, res, (error) => {
    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      })
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Identity document PDF is required'
      })
    }

    // Verify actual PDF file signature
    const pdfSignature = req.file.buffer
      .subarray(0, 5)
      .toString()

    if (pdfSignature !== '%PDF-') {
      return res.status(400).json({
        success: false,
        message: 'Invalid PDF file'
      })
    }

    next()
  })
}

export default uploadIdentityPDF
