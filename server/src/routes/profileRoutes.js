import express from 'express';
import { getStoreProfile, updateStoreProfile } from '../controllers/profileController.js';
import verifyToken from '../middlewares/verifyToken.js';
import { authorizeRoles, validateStoreProfile } from '../middlewares/validateRequest.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('owner', 'cashier'), getStoreProfile);
router.put('/', verifyToken, authorizeRoles('owner'), validateStoreProfile, updateStoreProfile);

export default router;
