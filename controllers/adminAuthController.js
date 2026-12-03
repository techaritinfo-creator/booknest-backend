
import Admin from '../models/Admin.js'
import jwt from 'jsonwebtoken'

// TEMPORARY: Create first Admin
export const createAdmin = async (req, res) => {
  try {
    const { name, email, password, setupKey } = req.body

    if (setupKey !== process.env.ADMIN_SETUP_KEY) {
      return res.status(401).json({
        success: false,
        message: 'Invalid setup key'
      })
    }

    const existingAdmin = await Admin.findOne({})

    if (existingAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Admin already exists'
      })
    }

    if (!name || !email || !password || password.length < 12) {
      return res.status(400).json({
        success: false,
        message: 'Valid name, email and password (minimum 12 characters) are required'
      })
    }

    const admin = await Admin.create({
      name,
      email: email.toLowerCase().trim(),
      password
    })

    return res.status(201).json({
      success: true,
      message: 'Admin created successfully',
      email: admin.email
    })
  } catch (error) {
    console.error('Admin Creation Error:', error.message)

    return res.status(500).json({
      success: false,
      message: 'Unable to create admin'
    })
  }
}

// ADMIN LOGIN
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      })
    }

    const admin = await Admin.findOne({
      email: email.toLowerCase().trim(),
      isActive: true
    }).select('+password')

    if (!admin || !(await admin.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })
    }

    const token = jwt.sign(
      {
        id: admin._id,
        role: admin.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    )

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    })
  } catch (error) {
    console.error('Admin Login Error:', error)

    return res.status(500).json({
      success: false,
      message: 'Server error during login'
    })
  }
}
