import express from 'express';
import { getDashboardSummary, getDashboardStats } from '../controllers/dashboardController.js';
import verifyToken from '../middlewares/verifyToken.js';
import { authorizeRoles, validateLowStockThreshold } from '../middlewares/validateRequest.js';

const router = express.Router();

router.get('/summary', verifyToken, authorizeRoles('owner'), getDashboardSummary);
router.get(
  '/stats',
  verifyToken,
  authorizeRoles('owner', 'cashier'),
  validateLowStockThreshold,
  getDashboardStats,
);

export default router;
