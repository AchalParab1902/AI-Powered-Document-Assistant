import { DocumentChunk } from '../models/index.js';
import { generateEmbeddings } from './aiService.js';

// Chunks sent to the AI provider per request. Also limits memory use: each
// batch is saved before the next one is requested.
export const EMBEDDING_BATCH_SIZE = 64;

export function deleteChunks(document) {
  return DocumentChunk.deleteMany({ documentId: document._id, userId: document.userId });
}

// Creates an embedding for every chunk and saves them in DocumentChunks.
// Replaces any chunks already there, so processing twice never duplicates them.
export async function embedAndStoreChunks(document, chunks) {
  await deleteChunks(document);
  for (let i = 0; i < chunks.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBEDDING_BATCH_SIZE);
    const embeddings = await generateEmbeddings(batch.map((chunk) => chunk.chunkText));
    await DocumentChunk.insertMany(
      batch.map((chunk, j) => ({ ...chunk, documentId: document._id, userId: document.userId, embedding: embeddings[j] })),
    );
  }
}
