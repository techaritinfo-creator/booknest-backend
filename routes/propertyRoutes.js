import express from 'express'

import {
  createProperty,
  getProperty,
  updateProperty
} from '../controllers/propertyController.js'

const router = express.Router()

router.post('/', createProperty)
router.get('/', getProperty)
router.put('/', updateProperty)

export default router
