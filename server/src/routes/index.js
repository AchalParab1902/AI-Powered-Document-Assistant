import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import documentRoutes from './documentRoutes.js';

// Mounts every feature router under /api.
// Later phases add: /chat, /agent.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);

export default router;
