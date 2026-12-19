import mongoose from 'mongoose';

const chatSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    title: {
      type: String,
      required: true,
      trim: true,
      default: 'New Conversation',
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    // v1.0 locks each session to one document, but this stays an array so
    // multi-document chat (v2.0) needs no schema change.
    relatedDocumentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Document',
      },
    ],
  },
  {
    timestamps: true,
    toJSON: {
      // Shape sent to clients: { id, title, relatedDocumentIds, createdAt, updatedAt }.
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        return ret;
      },
    },
  },
);

// Sidebar listing: "my chats, most recently active first".
chatSessionSchema.index({ userId: 1, updatedAt: -1 });

export default mongoose.model('ChatSession', chatSessionSchema);
