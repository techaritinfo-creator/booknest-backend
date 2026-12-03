
import express from 'express'
import {
  adminLogin,
  createAdmin
} from '../controllers/adminAuthController.js'

const router = express.Router()

// Temporary first Admin creation
router.post('/create', createAdmin)

// Admin Login
router.post('/login', adminLogin)

export default router
