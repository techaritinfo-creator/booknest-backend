
import Admin from '../models/Admin.js'

export const createInitialAdmin = async (req, res) => {
  try {
    // Allow setup only when no admin exists
    const adminExists = await Admin.exists({})

    if (adminExists) {
      return res.status(403).json({
        success: false,
        message: 'Admin account already exists. Setup is disabled.'
      })
    }

    const { name, email, password, setupKey } = req.body

    if (!name || !email || !password || !setupKey) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      })
    }

    if (setupKey !== process.env.ADMIN_SETUP_KEY) {
      return res.status(401).json({
        success: false,
        message: 'Invalid setup key'
      })
    }

    if (password.length < 12) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 12 characters'
      })
    }

    const admin = await Admin.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password
    })

    return res.status(201).json({
      success: true,
      message: 'Initial admin created successfully',
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email
      }
    })
  } catch (error) {
    console.error('Admin Setup Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Unable to create admin account'
    })
  }
}
