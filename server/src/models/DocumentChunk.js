import mongoose from 'mongoose';

// text-embedding-3-small produces 1536 numbers per text.
export const EMBEDDING_DIMENSIONS = 1536;

const documentChunkSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: [true, 'Parent documentId is required'],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    chunkText: {
      type: String,
      required: [true, 'Chunk text is required'],
    },
    chunkIndex: {
      type: Number,
      required: [true, 'Chunk index is required'],
      min: 0,
    },
    pageNumber: {
      type: Number,
      min: 1,
    },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === EMBEDDING_DIMENSIONS,
        message: (props) =>
          `Embedding must have exactly ${EMBEDDING_DIMENSIONS} dimensions (got ${props.value?.length ?? 0})`,
      },
      // Vectors are big (about 12KB each); leave them out of normal queries.
      select: false,
    },
  },
  // Chunks are written once and never edited, so only createdAt is kept.
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Fast cascade delete when the parent document is removed.
documentChunkSchema.index({ documentId: 1 });
// Tenant-scoped lookups.
documentChunkSchema.index({ userId: 1, documentId: 1 });
// The Atlas Vector Search index ("vector_index" on `embedding`) is a separate
// Atlas Search index, not a regular MongoDB index. services/vectorService.js creates it.

export default mongoose.model('DocumentChunk', documentChunkSchema);
