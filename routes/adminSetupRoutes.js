
import express from 'express'
import { createInitialAdmin } from '../controllers/adminSetupController.js'

const router = express.Router()

// One-time initial admin setup
router.post('/create', createInitialAdmin)

export default router
