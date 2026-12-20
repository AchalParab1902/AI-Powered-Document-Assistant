import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { currentPasswordLimit, profileLimit, settingsLimit } from '../middlewares/rateLimit.js';
import { uploadPhotoFile } from '../middlewares/photoMiddleware.js';
import { deleteAccount, deletePhoto, getPhoto, updateProfile, updateSettings, uploadPhoto } from '../controllers/profileController.js';

const router = Router();

router.use(protect);

router.patch('/', profileLimit, updateProfile);
router.patch('/settings', settingsLimit, updateSettings);
router.post('/delete', currentPasswordLimit, deleteAccount);
router.get('/photo', getPhoto);
router.put('/photo', profileLimit, uploadPhotoFile, uploadPhoto);
router.delete('/photo', deletePhoto);

export default router;
