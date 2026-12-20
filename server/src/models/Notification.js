import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = Object.freeze(['document_ready', 'document_failed', 'account', 'storage', 'update']);

// A message shown in the bell menu until the user removes it.
const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, maxlength: 120 },
    message: { type: String, required: true, maxlength: 600 },
    // Page of the app to open, such as "/documents".
    link: { type: String, default: null },
    readAt: { type: Date, default: null },
    // For messages a user must get only once (see config/appUpdates.js).
    key: { type: String },
    // Removed by the user. Only used with a key, so it is not delivered again.
    dismissed: { type: Boolean },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      // Shape sent to clients: { id, type, title, message, link, readAt, createdAt }.
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        delete ret.key;
        delete ret.dismissed;
        return ret;
      },
    },
  },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, key: 1 }, { unique: true, partialFilterExpression: { key: { $exists: true } } });

export default mongoose.model('Notification', notificationSchema);
