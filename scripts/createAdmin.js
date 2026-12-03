
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import Admin from '../models/Admin.js'
import connectDB from '../config/db.js'

dotenv.config()

// ADMIN DETAILS
const ADMIN_NAME = 'ADMIN'
const ADMIN_EMAIL = 'Teamarithub@gmail.com'
const ADMIN_PASSWORD = 'YOUR_NEW_PASSWORD'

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
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD
    })

    console.log('Admin account created successfully!')
  } catch (error) {
    console.error('Admin Creation Error:', error.message)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}

createAdmin()
