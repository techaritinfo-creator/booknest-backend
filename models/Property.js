
import mongoose from 'mongoose'

const propertySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      default: ''
    },

    address: {
      type: String,
      required: true
    },

    city: {
      type: String,
      required: true
    },

    state: {
      type: String,
      required: true
    },

    country: {
      type: String,
      default: 'India'
    },

    pincode: {
      type: String,
      default: ''
    },

    contactNumber: {
      type: String,
      default: ''
    },

    email: {
      type: String,
      lowercase: true,
      trim: true
    },

    // Maximum number of guests
    maxOccupancy: {
      type: Number,
      required: true,
      min: 1
    },

    // Number of guests covered by the base price
    baseOccupancy: {
      type: Number,
      default: 1,
      min: 1
    },

    // Default farmhouse booking price
    basePrice: {
      type: Number,
      default: 0,
      min: 0
    },

    checkInTime: {
      type: String,
      default: '01:00 PM'
    },

    checkOutTime: {
      type: String,
      default: '11:00 AM'
    },

    amenities: [{
      type: String
    }],

    images: [{
      type: String
    }],

    cancellationPolicy: {
      type: String,
      default: ''
    },
    termsAndConditions: {
      type: String,
      default: ''
    },

    bookingRefundPolicy: {
      type: String,
      default: ''
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
)

const Property = mongoose.model('Property', propertySchema)

export default Property
