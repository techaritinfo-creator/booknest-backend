import mongoose from 'mongoose'

const availabilitySchema = new mongoose.Schema(
  {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true
    },

    date: {
      type: Date,
      required: true
    },

    status: {
      type: String,
      enum: ['available', 'blocked'],
      default: 'available',
      required: true
    },

    reason: {
      type: String,
      default: ''
    },

    blockedBy: {
      type: String,
      default: 'admin'
    }
  },
  { timestamps: true }
)

availabilitySchema.index(
  { propertyId: 1, date: 1 },
  { unique: true }
)

const Availability = mongoose.model(
  'Availability',
  availabilitySchema
)

export default Availability
