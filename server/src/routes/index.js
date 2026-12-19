import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import documentRoutes from './documentRoutes.js';
import aiRoutes from './aiRoutes.js';
import chatRoutes from './chatRoutes.js';
import agentRoutes from './agentRoutes.js';

// Mounts every feature router under /api.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/ai', aiRoutes);
router.use('/chat', chatRoutes);
router.use('/agent', agentRoutes);

export default router;
