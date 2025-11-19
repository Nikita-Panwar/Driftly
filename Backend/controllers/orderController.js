const Order = require('../models/Order');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const Settings = require('../models/Settings');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const stripe = require('stripe');

// Create order
exports.createOrder = async (req, res) => {
  try {
    const { orderItems, paymentMethod, couponCode } = req.body;

    if (!orderItems || orderItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No order items provided'
      });
    }

    // Calculate prices
    let itemsPrice = 0;
    const processedItems = [];

    for (const item of orderItems) {
      const product = await Product.findById(item.product);
      
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Product not found: ${item.product}`
        });
      }

      if (product.status !== 'active') {
        return res.status(400).json({
          success: false,
          message: `Product is not available: ${product.title}`
        });
      }

      const price = product.discountPrice || product.price;
      itemsPrice += price;

      processedItems.push({
        product: product._id,
        title: product.title,
        price: price,
        image: product.thumbnailImage?.url || product.images[0]?.url
      });
    }

    // Get tax settings
    const settings = await Settings.findOne();
    let taxPrice = 0;
    if (settings && settings.tax.enabled) {
      taxPrice = (itemsPrice * settings.tax.percentage) / 100;
    }

    // Apply coupon if provided
    let discountPrice = 0;
    let couponApplied = null;

    if (couponCode) {
      const coupon = await Coupon.findOne({ 
        code: couponCode.toUpperCase(),
        isActive: true,
        validFrom: { $lte: new Date() },
        validUntil: { $gte: new Date() }
      });

      if (coupon) {
        // Check usage limits
        if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
          return res.status(400).json({
            success: false,
            message: 'Coupon usage limit exceeded'
          });
        }

        // Check user usage limit
        const userUsage = coupon.usedBy.find(u => u.user.toString() === req.user.id);
        if (userUsage && userUsage.usedCount >= coupon.userUsageLimit) {
          return res.status(400).json({
            success: false,
            message: 'You have already used this coupon maximum times'
          });
        }

        // Check minimum purchase amount
        if (itemsPrice < coupon.minPurchaseAmount) {
          return res.status(400).json({
            success: false,
            message: `Minimum purchase amount of ${coupon.minPurchaseAmount} required`
          });
        }

        // Calculate discount
        if (coupon.discountType === 'percentage') {
          discountPrice = (itemsPrice * coupon.discountValue) / 100;
          if (coupon.maxDiscountAmount && discountPrice > coupon.maxDiscountAmount) {
            discountPrice = coupon.maxDiscountAmount;
          }
        } else {
          discountPrice = coupon.discountValue;
        }

        couponApplied = {
          code: coupon.code,
          discount: discountPrice
        };
      }
    }

    const totalPrice = itemsPrice + taxPrice - discountPrice;

    // Create order
    const order = await Order.create({
      user: req.user.id,
      orderItems: processedItems,
      paymentInfo: {
        paymentMethod,
        transactionId: 'pending',
        paymentStatus: 'pending'
      },
      pricing: {
        itemsPrice,
        taxPrice,
        discountPrice,
        totalPrice
      },
      couponApplied,
      orderStatus: 'processing'
    });

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      order
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Verify payment and update order
exports.verifyPayment = async (req, res) => {
  try {
    const { orderId, paymentId, signature, paymentMethod } = req.body;

    const order = await Order.findById(orderId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Verify payment based on payment method
    let isValid = false;

    if (paymentMethod === 'razorpay') {
      const settings = await Settings.findOne();
      const razorpaySecret = settings?.paymentGateway?.razorpay?.keySecret || process.env.RAZORPAY_KEY_SECRET;
      
      const generatedSignature = crypto
        .createHmac('sha256', razorpaySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      isValid = generatedSignature === signature;
    } else if (paymentMethod === 'stripe') {
      // Stripe verification logic
      isValid = true; // Simplified for demo
    } else if (paymentMethod === 'paypal') {
      // PayPal verification logic
      isValid = true; // Simplified for demo
    }

    if (!isValid) {
      order.paymentInfo.paymentStatus = 'failed';
      await order.save();

      return res.status(400).json({
        success: false,
        message: 'Payment verification failed'
      });
    }

    // Update order
    order.paymentInfo.transactionId = paymentId;
    order.paymentInfo.paymentStatus = 'completed';
    order.paymentInfo.paidAt = Date.now();
    order.orderStatus = 'completed';

    // Generate download links
    const downloadLinks = [];
    for (const item of order.orderItems) {
      const product = await Product.findById(item.product);
      
      if (product && product.digitalFile) {
        const downloadToken = uuidv4();
        const settings = await Settings.findOne();
        const expiryHours = settings?.downloadSettings?.linkExpiryHours || 72;
        
        downloadLinks.push({
          product: product._id,
          downloadToken,
          expiresAt: new Date(Date.now() + expiryHours * 60 * 60 * 1000),
          downloadCount: 0,
          maxDownloads: settings?.downloadSettings?.maxDownloads || 5
        });

        // Increment download count
        product.downloads += 1;
        await product.save();
      }
    }

    order.downloadLinks = downloadLinks;

    // Update coupon usage if applied
    if (order.couponApplied) {
      const coupon = await Coupon.findOne({ code: order.couponApplied.code });
      if (coupon) {
        coupon.usedCount += 1;
        
        const userUsageIndex = coupon.usedBy.findIndex(u => u.user.toString() === req.user.id);
        if (userUsageIndex >= 0) {
          coupon.usedBy[userUsageIndex].usedCount += 1;
        } else {
          coupon.usedBy.push({
            user: req.user.id,
            usedCount: 1
          });
        }
        
        await coupon.save();
      }
    }

    await order.save();

    res.status(200).json({
      success: true,
      message: 'Payment verified successfully',
      order
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get user orders
exports.getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id })
      .sort('-createdAt')
      .populate('orderItems.product', 'title category');

    res.status(200).json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get single order
exports.getOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('orderItems.product', 'title category images')
      .populate('user', 'name email');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check if user owns this order or is admin
    if (order.user._id.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this order'
      });
    }

    res.status(200).json({
      success: true,
      order
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Download product
exports.downloadProduct = async (req, res) => {
  try {
    const { orderId, productId, token } = req.params;

    const order = await Order.findById(orderId);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check if user owns this order
    if (order.user.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to download this product'
      });
    }

    // Find download link
    const downloadLink = order.downloadLinks.find(
      dl => dl.product.toString() === productId && dl.downloadToken === token
    );

    if (!downloadLink) {
      return res.status(404).json({
        success: false,
        message: 'Download link not found'
      });
    }

    // Check if link expired
    if (new Date() > downloadLink.expiresAt) {
      return res.status(410).json({
        success: false,
        message: 'Download link has expired'
      });
    }

    // Check download limit
    if (downloadLink.downloadCount >= downloadLink.maxDownloads) {
      return res.status(403).json({
        success: false,
        message: 'Download limit exceeded'
      });
    }

    // Get product file
    const product = await Product.findById(productId);

    if (!product || !product.digitalFile) {
      return res.status(404).json({
        success: false,
        message: 'Product file not found'
      });
    }

    // Increment download count
    downloadLink.downloadCount += 1;
    await order.save();

    // Send file
    const filePath = product.digitalFile.path;
    res.download(filePath, product.digitalFile.originalName);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get all orders (Admin only)
exports.getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .sort('-createdAt')
      .populate('user', 'name email')
      .populate('orderItems.product', 'title');

    const totalRevenue = orders.reduce((acc, order) => {
      if (order.paymentInfo.paymentStatus === 'completed') {
        return acc + order.pricing.totalPrice;
      }
      return acc;
    }, 0);

    res.status(200).json({
      success: true,
      count: orders.length,
      totalRevenue,
      orders
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Update order status (Admin only)
exports.updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    order.orderStatus = status;
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      order
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
