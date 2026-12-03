
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import Admin from '../models/Admin.js'
import connectDB from '../config/db.js'

dotenv.config()

// ADMIN DETAILS — YAHAN APNI DETAILS DALO
const ADMIN_NAME = 'BookNest Admin'
const ADMIN_EMAIL = 'your-email@example.com'
const ADMIN_PASSWORD = 'YourStrongPassword123!'

const createAdmin = async () => {
  try {
    await connectDB()

    const existingAdmin = await Admin.findOne({
      email: ADMIN_EMAIL.toLowerCase().trim()
    })

    if (existingAdmin) {
      console.log('Admin already exists!')
      return
    }

    await Admin.create({
      // ADMIN DETAILS
      const ADMIN_NAME = 'ADMIN'
      const ADMIN_EMAIL = 'Teamarithub@gmail.com'
      const ADMIN_PASSWORD = 'Techarit@135'
    })

    console.log('Admin account created successfully!')
  } catch (error) {
    console.error('Admin Creation Error:', error.message)
  } finally {
    await mongoose.disconnect()
  }
}

createAdmin()
