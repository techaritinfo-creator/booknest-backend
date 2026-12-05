
import mongoose from 'mongoose'

const taxSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    percentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },

    description: {
      type: String,
      default: '',
      trim: true
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
)

const Tax = mongoose.model('Tax', taxSchema)

export default Tax
