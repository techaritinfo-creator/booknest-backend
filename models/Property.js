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

    maxOccupancy: {
      type: Number,
      required: true,
      min: 1
    },

    minOccupancy: {
      type: Number,
      default: 1,
      min: 1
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

    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
)

const Property = mongoose.model('Property', propertySchema)

export default Property
