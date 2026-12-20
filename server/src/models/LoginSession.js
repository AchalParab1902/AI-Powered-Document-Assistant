import mongoose from 'mongoose';

// One signed-in browser. Its login token names this record and stops working
// when the record is deleted. MongoDB removes expired ones itself.
const loginSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    device: { type: String, required: true }, // "Chrome on Windows", see utils/device.js
    kind: { type: String, enum: ['desktop', 'mobile', 'tablet', 'unknown'], required: true },
    lastActiveAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export default mongoose.model('LoginSession', loginSessionSchema);
