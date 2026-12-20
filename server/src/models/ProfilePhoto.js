import mongoose from 'mongoose';

// A user's profile photo. Kept in the database, not on disk: photos are small,
// and many hosts clear the disk at every restart. Kept apart from User, which
// is loaded with every request.
const profilePhotoSchema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // the owner, so there is at most one
  data: { type: Buffer, required: true },
  contentType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
});

export default mongoose.model('ProfilePhoto', profilePhotoSchema);
