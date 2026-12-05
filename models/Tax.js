
import mongoose from 'mongoose'

const taxSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      default: '',
      trim: true
    },

    value: {
      type: Number,
      required: true,
      min: 0
    },

    unit: {
      type: String,
      enum: ['Percentage', 'Fixed Amount'],
      default: 'Percentage',
      required: true
    },

    active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
)

const Tax = mongoose.model('Tax', taxSchema)

export default Tax
