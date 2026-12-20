import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import profileRoutes from './profileRoutes.js';
import documentRoutes from './documentRoutes.js';
import aiRoutes from './aiRoutes.js';
import chatRoutes from './chatRoutes.js';
import agentRoutes from './agentRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import notificationRoutes from './notificationRoutes.js';

// Mounts every feature router under /api.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/profile', profileRoutes);
router.use('/documents', documentRoutes);
router.use('/ai', aiRoutes);
router.use('/chat', chatRoutes);
router.use('/agent', agentRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationRoutes);

export default router;
