// Creates the Atlas Vector Search index if needed and waits until it can be
// used. Safe to run again at any time. Run with: npm run vector:index
import { connectDB, disconnectDB } from '../src/config/db.js';
import { ensureVectorIndex, getVectorIndex, VECTOR_INDEX_NAME } from '../src/services/vectorService.js';

const TIMEOUT_MS = 5 * 60_000;
let exitCode = 1;

try {
  await connectDB();
  const created = await ensureVectorIndex();
  console.log(created ? `Created "${VECTOR_INDEX_NAME}". Atlas is building it...` : `"${VECTOR_INDEX_NAME}" already exists.`);

  const started = Date.now();
  let index = await getVectorIndex();
  while (!index?.queryable && index?.status !== 'FAILED' && Date.now() - started < TIMEOUT_MS) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    index = await getVectorIndex();
  }
  if (index?.queryable) {
    console.log('The index is ready for searches.');
    exitCode = 0;
  } else {
    console.log(`The index is not ready (status: ${index?.status}). Check Search & Vector Search in Atlas.`);
  }
} catch (err) {
  console.error(`Failed: ${err.message}`);
}
await disconnectDB();
process.exit(exitCode);
