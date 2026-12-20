import app from './app.js';
import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { resumePendingDocuments } from './services/documentProcessor.js';
import { describeAi, isAiConfigured } from './services/aiService.js';
import { getEmailProvider } from './services/emailService.js';
import { ensureVectorIndex } from './services/vectorService.js';

async function start() {
  // Connect to the database first: no point accepting requests without it.
  await connectDB();

  // Finish any uploads that were still being processed when the server last stopped.
  const resumed = await resumePendingDocuments();
  if (resumed > 0) console.log(`Resuming processing of ${resumed} document(s)`);

  // Like the regular indexes, created automatically in development only; in
  // production run `npm run vector:index` once. The server still starts without it.
  if (!env.isProduction) {
    ensureVectorIndex()
      .then((created) => created && console.log('Vector search index created; Atlas is building it'))
      .catch((err) => console.warn(`Could not check the vector search index: ${err.message}`));
  }

  const ai = describeAi();
  if (isAiConfigured()) {
    console.log(`AI: ${ai.label}, model ${ai.model}`);
  } else {
    console.warn('AI: no API key is set, so AI features are switched off. See server/.env.example.');
  }

  const emailProvider = getEmailProvider();
  if (emailProvider) {
    console.log(`Email: ${emailProvider}`);
  } else {
    console.warn('Email: not set up, so users cannot reset their password. See server/.env.example.');
  }

  const server = app.listen(env.port, () => {
    console.log(`Server running in ${env.nodeEnv} mode on http://localhost:${env.port}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${env.port} is already in use. Set a different PORT in .env.`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });

  // Close the server and database cleanly on Ctrl+C or when a host stops the process.
  function shutdown(signal) {
    console.log(`${signal} received, shutting down...`);
    // Give answers that are being written some time, but do not wait forever.
    setTimeout(() => process.exit(1), 25_000).unref();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
