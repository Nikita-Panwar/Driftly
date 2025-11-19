const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  siteName: {
    type: String,
    default: 'YBT Digital'
  },
  siteDescription: {
    type: String,
    default: 'Digital Product Marketplace'
  },
  logo: {
    url: String,
    public_id: String
  },
  favicon: {
    url: String,
    public_id: String
  },
  contactEmail: {
    type: String,
    default: 'support@ybtdigital.com'
  },
  contactPhone: {
    type: String
  },
  socialLinks: {
    facebook: String,
    twitter: String,
    instagram: String,
    linkedin: String
  },
  paymentGateway: {
    active: {
      type: String,
      enum: ['razorpay', 'stripe', 'paypal'],
      default: 'razorpay'
    },
    razorpay: {
      keyId: String,
      keySecret: String,
      enabled: {
        type: Boolean,
        default: false
      }
    },
    stripe: {
      publishableKey: String,
      secretKey: String,
      enabled: {
        type: Boolean,
        default: false
      }
    },
    paypal: {
      clientId: String,
      clientSecret: String,
      enabled: {
        type: Boolean,
        default: false
      }
    }
  },
  tax: {
    enabled: {
      type: Boolean,
      default: false
    },
    type: {
      type: String,
      enum: ['gst', 'vat', 'sales_tax'],
      default: 'gst'
    },
    percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    }
  },
  currency: {
    code: {
      type: String,
      default: 'USD'
    },
    symbol: {
      type: String,
      default: '$'
    }
  },
  emailNotifications: {
    orderConfirmation: {
      type: Boolean,
      default: true
    },
    paymentFailed: {
      type: Boolean,
      default: true
    },
    refundProcessed: {
      type: Boolean,
      default: true
    },
    newTicket: {
      type: Boolean,
      default: true
    }
  },
  downloadSettings: {
    maxDownloads: {
      type: Number,
      default: 5
    },
    linkExpiryHours: {
      type: Number,
      default: 72
    }
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt field before saving
settingsSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Settings', settingsSchema);
