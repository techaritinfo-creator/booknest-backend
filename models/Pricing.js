import mongoose from 'mongoose'

const pricingSchema = new mongoose.Schema(
  {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true
    },

    planName: {
      type: String,
      required: true,
      default: 'Standard Pricing'
    },

    pricingType: {
      type: String,
      enum: ['standard', 'peak'],
      required: true
    },

    startDate: {
      type: Date,
      default: null
    },

    endDate: {
      type: Date,
      default: null
    },

    rates: [
      {
        persons: {
          type: Number,
          required: true
        },
        mon: { type: Number, required: true, min: 0 },
        tue: { type: Number, required: true, min: 0 },
        wed: { type: Number, required: true, min: 0 },
        thu: { type: Number, required: true, min: 0 },
        fri: { type: Number, required: true, min: 0 },
        sat: { type: Number, required: true, min: 0 },
        sun: { type: Number, required: true, min: 0 }
      }
    ]
  },
  { timestamps: true }
)

const Pricing = mongoose.model('Pricing', pricingSchema)

export default Pricing
