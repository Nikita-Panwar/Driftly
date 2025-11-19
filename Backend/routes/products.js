const express = require('express');
const router = express.Router();
const {
  getAllProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  getCategories,
  getRelatedProducts
} = require('../controllers/productController');
const { protect, adminOnly } = require('../middleware/auth');
const { uploadProductFile } = require('../utils/fileUpload');

router.get('/', getAllProducts);
router.get('/categories', getCategories);
router.get('/:id', getProduct);
router.get('/:id/related', getRelatedProducts);
router.post('/', protect, adminOnly, uploadProductFile.single('file'), createProduct);
router.put('/:id', protect, adminOnly, uploadProductFile.single('file'), updateProduct);
router.delete('/:id', protect, adminOnly, deleteProduct);

module.exports = router;
