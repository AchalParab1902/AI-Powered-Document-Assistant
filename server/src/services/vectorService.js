import { DocumentChunk, EMBEDDING_DIMENSIONS } from '../models/index.js';

export const VECTOR_INDEX_NAME = 'vector_index';

// userId and documentId are filter fields, so a search only ever looks at
// chunks of one document belonging to one user.
const INDEX_DEFINITION = {
  fields: [
    { type: 'vector', path: 'embedding', numDimensions: EMBEDDING_DIMENSIONS, similarity: 'cosine' },
    { type: 'filter', path: 'userId' },
    { type: 'filter', path: 'documentId' },
  ],
};

// Returns the Atlas index ({ status, queryable, ... }), or null if there is none.
export async function getVectorIndex() {
  const [index] = await DocumentChunk.collection.listSearchIndexes(VECTOR_INDEX_NAME).toArray();
  return index ?? null;
}

// Creates the Atlas Vector Search index if it is missing. Returns true if it
// was created. Atlas then builds it in the background (usually under a minute).
export async function ensureVectorIndex() {
  await DocumentChunk.createCollection(); // an index needs an existing collection
  if (await getVectorIndex()) return false;
  try {
    await DocumentChunk.collection.createSearchIndex({
      name: VECTOR_INDEX_NAME,
      type: 'vectorSearch',
      definition: INDEX_DEFINITION,
    });
    return true;
  } catch (err) {
    if (err.codeName === 'IndexAlreadyExists') return false; // created by another process meanwhile
    throw err;
  }
}

// The chunks of one document closest in meaning to the query vector, best first:
// [{ _id, chunkText, chunkIndex, pageNumber, score }]
export function searchChunks({ queryVector, userId, documentId, limit }) {
  return DocumentChunk.aggregate([
    {
      $vectorSearch: {
        index: VECTOR_INDEX_NAME,
        path: 'embedding',
        queryVector,
        // Both must be ObjectIds: aggregations do not convert strings.
        filter: { $and: [{ userId: { $eq: userId } }, { documentId: { $eq: documentId } }] },
        // Compare every chunk of the document instead of approximating. The
        // filter leaves at most a few thousand, so this is fast and misses nothing.
        exact: true,
        limit,
      },
    },
    { $project: { documentId: 1, chunkText: 1, chunkIndex: 1, pageNumber: 1, score: { $meta: 'vectorSearchScore' } } },
  ]);
}
