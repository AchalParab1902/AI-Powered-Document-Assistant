import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';

// Mounts every feature router under /api.
// Later phases add: /documents, /chat, /agent.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);

export default router;
