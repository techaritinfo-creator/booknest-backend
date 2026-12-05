
import mongoose from 'mongoose'

const rateSchema = new mongoose.Schema(
  {
    persons: {
      type: Number,
      required: true
    },
    mon: { type: Number, default: 0 },
    tue: { type: Number, default: 0 },
    wed: { type: Number, default: 0 },
    thu: { type: Number, default: 0 },
    fri: { type: Number, default: 0 },
    sat: { type: Number, default: 0 },
    sun: { type: Number, default: 0 }
  },
  { _id: false }
)

const calendarRateSchema = new mongoose.Schema(
  {
    persons: {
      type: Number,
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    pricingType: {
      type: String,
      enum: ['standard', 'peak', 'bulk', 'special'],
      required: true
    }
  },
  { _id: false }
)

const calendarDateSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true
    },
    rates: {
      type: [calendarRateSchema],
      default: []
    }
  },
  { _id: false }
)

const pricingSchema = new mongoose.Schema(
  {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      unique: true
    },

    standardRates: {
      type: [rateSchema],
      default: []
    },

    peakRates: [
      {
        planName: {
          type: String,
          default: 'Peak Season Pricing'
        },
        startDate: {
          type: String,
          required: true
        },
        endDate: {
          type: String,
          required: true
        },
        rates: {
          type: [rateSchema],
          default: []
        }
      }
    ],

    calendarPrices: {
      type: [calendarDateSchema],
      default: []
    }
  },
  { timestamps: true }
)

const Pricing = mongoose.model('Pricing', pricingSchema)

export default Pricing
