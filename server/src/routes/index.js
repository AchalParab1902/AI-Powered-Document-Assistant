import { Router } from 'express';
import healthRoutes from './healthRoutes.js';

// Mounts every feature router under /api.
// Later phases add: /auth, /documents, /chat, /agent.
const router = Router();

router.use('/health', healthRoutes);

export default router;
