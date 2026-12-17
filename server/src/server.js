import app from './app.js';
import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { resumePendingDocuments } from './services/documentProcessor.js';
import { isAiConfigured } from './services/aiService.js';

async function start() {
  // Connect to the database first: no point accepting requests without it.
  await connectDB();

  // Finish any uploads that were still being processed when the server last stopped.
  const resumed = await resumePendingDocuments();
  if (resumed > 0) console.log(`Resuming processing of ${resumed} document(s)`);

  if (isAiConfigured()) {
    console.log(`AI: OpenAI, model ${env.openaiChatModel}`);
  } else {
    console.warn('AI: OPENAI_API_KEY is not set, so AI features are switched off. See server/.env.example.');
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
