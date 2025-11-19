const express = require('express');
const router = express.Router();
const {
  createCoupon,
  getAllCoupons,
  getCoupon,
  validateCoupon,
  updateCoupon,
  deleteCoupon
} = require('../controllers/couponController');
const { protect, adminOnly } = require('../middleware/auth');

router.post('/', protect, adminOnly, createCoupon);
router.get('/', protect, adminOnly, getAllCoupons);
router.post('/validate', protect, validateCoupon);
router.get('/:id', protect, adminOnly, getCoupon);
router.put('/:id', protect, adminOnly, updateCoupon);
router.delete('/:id', protect, adminOnly, deleteCoupon);

module.exports = router;
