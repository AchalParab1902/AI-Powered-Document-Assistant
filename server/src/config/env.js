import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// server/ folder, so relative paths in .env do not depend on where node was started.
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Real environment variables, such as those set by a host, win over the file.
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });

// Central place for reading environment variables, so the rest of the
// code never touches process.env directly.
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  // Other origin that may call the API. In production the frontend has the same one.
  clientUrl: process.env.CLIENT_URL || (process.env.NODE_ENV === 'production' ? false : 'http://localhost:5173'),
  // How many proxies stand between users and this server (0 in development,
  // usually 1 at a host). Too low: all users seem to have one address and share
  // its rate limits. Too high: users can fake their address.
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  // The built frontend, served by this server in production.
  clientDist: path.resolve(serverRoot, '..', 'client', 'dist'),
  mongodbUri: process.env.MONGODB_URI,
  // Used instead of whatever database name is in the URI, so data never
  // lands in Atlas's default "test" database by accident.
  mongodbDbName: process.env.MONGODB_DB_NAME || 'doc-assistant',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Where uploaded PDFs are saved. Outside src/ and never served publicly.
  uploadDir: path.resolve(serverRoot, process.env.UPLOAD_DIR || 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 10,
  // How much each user may store in total.
  storageLimitMb: Number(process.env.STORAGE_LIMIT_MB) || 200,

  // AI provider: 'openai' or 'gemini'. If not set, the one that has a key
  // (OpenAI if both do). Optional: without a key the app runs and AI routes
  // answer 503 "not configured". Keys never leave the server.
  aiProvider: process.env.AI_PROVIDER?.trim().toLowerCase() || (process.env.GEMINI_API_KEY?.trim() && !process.env.OPENAI_API_KEY?.trim() ? 'gemini' : 'openai'),
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  openaiChatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
  // Must support 1536 dimensions. After changing it, all documents need new embeddings.
  openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
  // Only for OpenAI-compatible endpoints (e.g. Azure OpenAI) or tests.
  openaiBaseUrl: process.env.OPENAI_BASE_URL || undefined,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiChatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
  // Not a setting: geminiService.js is written for how this model works.
  geminiEmbeddingModel: 'gemini-embedding-001',
  geminiBaseUrl: undefined, // only set by tests
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 30_000,
  aiMaxRetries: Number.isInteger(Number(process.env.AI_MAX_RETRIES)) && process.env.AI_MAX_RETRIES !== ''
    ? Number(process.env.AI_MAX_RETRIES)
    : 2,

  // Email, for password codes. Optional: without it the app runs, but users
  // cannot reset their password. Brevo is used if it has a key, otherwise SMTP.
  smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtpPort: Number(process.env.SMTP_PORT) || 465,
  smtpUser: process.env.SMTP_USER?.trim() || '',
  smtpPass: process.env.SMTP_PASS?.trim() || '',
  brevoApiKey: process.env.BREVO_API_KEY?.trim() || '',
  brevoBaseUrl: 'https://api.brevo.com/v3', // only changed by tests
  emailFrom: process.env.EMAIL_FROM?.trim() || process.env.SMTP_USER?.trim() || '',
  emailFromName: process.env.EMAIL_FROM_NAME?.trim() || 'DocuMind',
};

// Google shows app passwords in groups of four, but they contain no spaces.
if (env.smtpHost === 'smtp.gmail.com') env.smtpPass = env.smtpPass.replaceAll(' ', '');

env.maxUploadBytes = env.maxUploadMb * 1024 * 1024;
env.storageLimitBytes = env.storageLimitMb * 1024 * 1024;

env.isProduction = env.nodeEnv === 'production';

// Fail fast with a clear message instead of a confusing error later.
const required = { MONGODB_URI: env.mongodbUri, JWT_SECRET: env.jwtSecret };
const missing = Object.keys(required).filter((key) => !required[key]);
if (missing.length > 0) {
  throw new Error(`Missing required environment variable(s): ${missing.join(', ')}. See server/.env.example.`);
}

// A short secret can be brute-forced, which would let anyone forge login tokens.
if (env.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long. See server/.env.example.');
}

// The example is public, so anyone could forge tokens signed with it.
if (env.jwtSecret.startsWith('replace-with-')) {
  throw new Error('JWT_SECRET is still the example value. Generate your own, see server/.env.example.');
}

if (!['openai', 'gemini'].includes(env.aiProvider)) {
  throw new Error('AI_PROVIDER must be openai or gemini. See server/.env.example.');
}

export default env;
