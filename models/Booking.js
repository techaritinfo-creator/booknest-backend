import mongoose from 'mongoose'
const paymentEntrySchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    paymentDate: {
      type: Date,
      required: true
    },
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'cash', 'upi', 'bank-transfer', 'other'],
      required: true
    },
    transactionId: {
      type: String,
      default: '',
      trim: true
    },
    narration: {
      type: String,
      default: '',
      trim: true
    }
  },
  { timestamps: true }
)
const offlineFoodItemSchema = new mongoose.Schema(
  {
    packageName: {
      type: String,
      required: true,
      trim: true
    },
    peopleCount: {
      type: Number,
      required: true,
      min: 1
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    }
  },
  { _id: true }
)

const amountAdjustmentSchema = new mongoose.Schema(
  {
    previousAmount: {
      type: Number,
      required: true,
      min: 0
    },
    newAmount: {
      type: Number,
      required: true,
      min: 0
    },
    changeAmount: {
      type: Number,
      required: true
    },
    reason: {
      type: String,
      required: true,
      trim: true
    },
    adjustedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
)

const checkoutExtensionSchema = new mongoose.Schema(
  {
    previousCheckOut: {
      type: Date,
      required: true
    },
    newCheckOut: {
      type: Date,
      required: true
    },
    addedNights: {
      type: Number,
      required: true,
      min: 1
    },
    additionalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    extendedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
)
const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      unique: true,
      default: () => `BN${Date.now()}`
    },
    receiptNumber: {
      type: String,
      unique: true,
      sparse: true
    },
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true
    },
    
    razorpayOrderId: {
      type: String,
      unique: true,
      sparse: true
    },
    
    razorpayPaymentId: {
      type: String,
      default: ''
    },
    
    razorpaySignature: {
      type: String,
      default: ''
    },
    
    paymentMethod: {
      type: String,
      enum: [
        'razorpay',
        'pay-at-property',
        'cash',
        'upi',
        'bank-transfer',
        'other'
      ],
      default: 'razorpay'
    },
    narration: {
    type: String,
    default: '',
    trim: true
  },
    paymentDate: {
      type: Date,
      default: null
    },  
    currency: {
      type: String,
      default: 'INR'
    },
    
    holdExpiresAt: {
      type: Date,
      default: null,
      index: true
    },

    guest: {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, lowercase: true, trim: true },
      phone: { type: String, required: true, trim: true },
      whatsapp: { type: String, default: '', trim: true },
      address: { type: String, default: '' },
      city: { type: String, default: '' },
      country: { type: String, default: 'India' }
    },

    checkIn: {
      type: Date,
      required: true
    },

    checkOut: {
      type: Date,
      required: true
    },
    dailyPricing: [
  {
    date: {
      type: Date,
      required: true
    },
    persons: {
      type: Number,
      required: true
    },
    amount: {
      type: Number,
      required: true
    },
    pricingType: {
      type: String,
      enum: ['standard', 'bulk', 'special'],
      required: true
    }
  }
],

    adults: {
      type: Number,
      required: true,
      min: 1,
      default: 1
    },

    children: {
      type: Number,
      default: 0,
      min: 0
    },

    selectedMeals: [
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AdditionalItem',
      required: true
    },
    name: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    price: {
      type: Number,
      required: true,
      min: 0
    }
  }
],
    offlineFoodItems: {
      type: [offlineFoodItemSchema],
      default: []
    },

    specialRequests: {
      type: String,
      default: ''
    },
    identityDocument: {
      documentType: {
        type: String,
        enum: ['aadhaar', 'passport', 'voter-id'],
        default: null
      },
      fileName: {
        type: String,
        default: ''
      },
      storageKey: {
        type: String,
        default: ''
      },
      mimeType: {
        type: String,
        default: ''
      },
      uploadedAt: {
        type: Date,
        default: null
      }
    },
    baseAmount: {
      type: Number,
      default: 0
    },
    foodTotal: {
      type: Number,
      default: 0,
      min: 0
    },

    taxAmount: {
      type: Number,
      default: 0
    },
    taxBreakdown: [
      {
        taxId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Tax',
          default: null
        },
        name: {
          type: String,
          required: true
        },
        description: {
          type: String,
          default: ''
        },
        value: {
          type: Number,
          required: true
        },
        unit: {
          type: String,
          enum: ['Percentage', 'Fixed Amount'],
          required: true
        },
        amount: {
          type: Number,
          required: true,
          min: 0
        }
      }
    ],
    totalAmount: {
      type: Number,
      required: true,
      default: 0
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0
    },
    
    dueAmount: {
      type: Number,
      default: 0,
      min: 0
    },

    payments: {
      type: [paymentEntrySchema],
      default: []
    },    
    amountAdjustments: {
      type: [amountAdjustmentSchema],
      default: []
    },
    checkoutExtensions: {
      type: [checkoutExtensionSchema],
      default: []
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Processing', 'Paid', 'Partially Paid', 'Failed', 'Refunded'],
      default: 'Pending'
    },

    bookingStatus: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Cancelled', 'Completed'],
      default: 'Pending'
    }
  },
  { timestamps: true }
)

const Booking = mongoose.model('Booking', bookingSchema)

export default Booking
