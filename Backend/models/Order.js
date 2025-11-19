const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  orderItems: [{
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    title: {
      type: String,
      required: true
    },
    price: {
      type: Number,
      required: true
    },
    image: {
      type: String
    }
  }],
  paymentInfo: {
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'stripe', 'paypal'],
      required: true
    },
    transactionId: {
      type: String,
      required: true
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'refunded'],
      default: 'pending'
    },
    paidAt: {
      type: Date
    }
  },
  pricing: {
    itemsPrice: {
      type: Number,
      required: true,
      default: 0.0
    },
    taxPrice: {
      type: Number,
      required: true,
      default: 0.0
    },
    discountPrice: {
      type: Number,
      default: 0.0
    },
    totalPrice: {
      type: Number,
      required: true,
      default: 0.0
    }
  },
  couponApplied: {
    code: String,
    discount: Number
  },
  orderStatus: {
    type: String,
    enum: ['processing', 'completed', 'refunded', 'cancelled'],
    default: 'processing'
  },
  downloadLinks: [{
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    },
    downloadToken: String,
    expiresAt: Date,
    downloadCount: {
      type: Number,
      default: 0
    },
    maxDownloads: {
      type: Number,
      default: 5
    }
  }],
  invoice: {
    invoiceNumber: String,
    invoiceUrl: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt field before saving
orderSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Order', orderSchema);
