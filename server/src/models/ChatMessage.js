import mongoose from 'mongoose';

export const MESSAGE_ROLES = Object.freeze(['user', 'assistant', 'system']);

// One citation: where in which document an answer came from.
const sourceReferenceSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
    },
    documentName: {
      type: String,
      required: true,
    },
    pageNumber: {
      type: Number,
      min: 1,
    },
    chunkSnippet: {
      type: String,
      maxlength: 1000,
    },
  },
  { _id: false },
);

const chatMessageSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatSession',
      required: [true, 'Parent sessionId is required'],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    role: {
      type: String,
      enum: { values: MESSAGE_ROLES, message: 'Role must be user, assistant or system' },
      required: [true, 'Message role is required'],
    },
    content: {
      type: String,
      required: [true, 'Message content is required'],
    },
    sourceReferences: {
      type: [sourceReferenceSchema],
      default: [],
    },
    // Functions the AI used for an answer (utils/aiTools.js). Empty means it is
    // based on neither the document nor the account. Missing on questions and
    // on answers from before Phase 15.
    toolsUsed: {
      type: [String],
      default: undefined,
    },
    // The answer was cut off at the output limit.
    truncated: {
      type: Boolean,
      default: false,
    },
  },
  {
    // Messages are never edited, so only createdAt is kept.
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      // Shape sent to clients: { id, sessionId, role, content, sourceReferences,
      // toolsUsed?, truncated, createdAt }.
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

// Replay a conversation in order.
chatMessageSchema.index({ sessionId: 1, createdAt: 1 });
// "My questions per day" on the dashboard.
chatMessageSchema.index({ userId: 1, role: 1, createdAt: -1 });

export default mongoose.model('ChatMessage', chatMessageSchema);
