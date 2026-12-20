import mongoose from 'mongoose';

export const DOCUMENT_STATUS = Object.freeze({
  PROCESSING: 'Processing',
  READY: 'Ready',
  FAILED: 'Failed',
});

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    originalName: {
      type: String,
      required: [true, 'Original file name is required'],
      trim: true,
      maxlength: [255, 'File name cannot exceed 255 characters'],
    },
    storedFileReference: {
      type: String,
      required: [true, 'Stored file reference is required'],
    },
    size: {
      type: Number,
      required: [true, 'File size is required'],
      min: [1, 'File cannot be empty'],
    },
    mimeType: {
      type: String,
      required: [true, 'MIME type is required'],
      enum: { values: ['application/pdf'], message: 'Only PDF files are allowed' },
    },
    status: {
      type: String,
      enum: Object.values(DOCUMENT_STATUS),
      default: DOCUMENT_STATUS.PROCESSING,
      required: true,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    pageCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    // When the owner last opened the file or asked about it.
    lastAccessedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      // Shape sent to clients: { id, originalName, size, mimeType, status, errorMessage,
      // pageCount, isFavorite, lastAccessedAt, createdAt, updatedAt }. Where the file sits on the server stays private.
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        delete ret.storedFileReference;
        return ret;
      },
    },
  },
);

// Dashboard listing: "my documents, newest first".
documentSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('Document', documentSchema);
