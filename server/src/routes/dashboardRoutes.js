import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { dashboard } from '../controllers/dashboardController.js';

const router = Router();

router.get('/', protect, dashboard);

export default router;
