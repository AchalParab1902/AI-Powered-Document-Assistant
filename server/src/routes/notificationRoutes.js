import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { deleteNotification, listNotifications, markAllRead, markRead } from '../controllers/notificationController.js';

const router = Router();

router.use(protect);

router.get('/', listNotifications);
router.post('/read-all', markAllRead);
router.post('/:id/read', markRead);
router.delete('/:id', deleteNotification);

export default router;
