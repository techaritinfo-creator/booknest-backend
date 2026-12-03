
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
      enum: ['standard', 'peak', 'bulk', 'special'],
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

    specialDate: {
      type: Date,
      default: null
    },

    selectedDays: [{
      type: String,
      enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
    }],

    rates: [
      {
        persons: {
          type: Number,
          required: true
        },
        mon: { type: Number, default: 0, min: 0 },
        tue: { type: Number, default: 0, min: 0 },
        wed: { type: Number, default: 0, min: 0 },
        thu: { type: Number, default: 0, min: 0 },
        fri: { type: Number, default: 0, min: 0 },
        sat: { type: Number, default: 0, min: 0 },
        sun: { type: Number, default: 0, min: 0 }
      }
    ],

    prices: {
      type: Map,
      of: Number,
      default: {}
    }
  },
  { timestamps: true }
)

const Pricing = mongoose.model('Pricing', pricingSchema)

export default Pricing
