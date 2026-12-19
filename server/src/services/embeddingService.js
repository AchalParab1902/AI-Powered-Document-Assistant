import { setTimeout as sleep } from 'node:timers/promises';
import { DocumentChunk } from '../models/index.js';
import { generateEmbeddings } from './aiService.js';

// Chunks sent to the AI provider per request. Also limits memory use: each
// batch is saved before the next one is requested.
export const EMBEDDING_BATCH_SIZE = 64;

// Free plans allow little text per minute, so a long document has to wait.
const MAX_WAITS = 5;
const DEFAULT_WAIT_SECONDS = 30;
const MAX_WAIT_SECONDS = 65;

// Like generateEmbeddings, but waits when the provider is busy. Only for
// background work: it can take minutes.
export async function embedWithPatience(texts) {
  for (let waits = 0; ; waits += 1) {
    try {
      return await generateEmbeddings(texts);
    } catch (err) {
      if (err.code !== 'RATE_LIMITED' || waits >= MAX_WAITS) throw err;
      const seconds = Math.min(err.details.retryAfterSeconds ?? DEFAULT_WAIT_SECONDS, MAX_WAIT_SECONDS);
      console.warn(`AI rate limit reached while preparing a document; trying again in ${seconds} s`);
      await sleep(seconds * 1000);
    }
  }
}

export function deleteChunks(document) {
  return DocumentChunk.deleteMany({ documentId: document._id, userId: document.userId });
}

// Creates an embedding for every chunk and saves them in DocumentChunks.
// Replaces any chunks already there, so processing twice never duplicates them.
export async function embedAndStoreChunks(document, chunks) {
  await deleteChunks(document);
  for (let i = 0; i < chunks.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBEDDING_BATCH_SIZE);
    const embeddings = await embedWithPatience(batch.map((chunk) => chunk.chunkText));
    await DocumentChunk.insertMany(
      batch.map((chunk, j) => ({ ...chunk, documentId: document._id, userId: document.userId, embedding: embeddings[j] })),
    );
  }
}
