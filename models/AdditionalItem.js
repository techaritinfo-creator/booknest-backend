
import mongoose from 'mongoose'

const additionalItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      required: true,
      trim: true
    },

    price: {
      type: Number,
      required: true,
      min: 0
    },

    type: {
      type: String,
      enum: ['meal', 'service'],
      required: true,
      default: 'meal'
    },

    image: {
      type: String,
      default: ''
    },

    active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
)

const AdditionalItem = mongoose.model(
  'AdditionalItem',
  additionalItemSchema
)

export default AdditionalItem
