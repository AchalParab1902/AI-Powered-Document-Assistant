import 'dotenv/config';

// Central place for reading environment variables, so the rest of the
// code never touches process.env directly.
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI,
  // Used instead of whatever database name is in the URI, so data never
  // lands in Atlas's default "test" database by accident.
  mongodbDbName: process.env.MONGODB_DB_NAME || 'doc-assistant',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
};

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

export default env;
