import mongoose from 'mongoose';
import env from './env.js';

// Hide credentials if a driver error message ever includes the URI.
const redact = (text) => String(text).replace(/mongodb(\+srv)?:\/\/\S+/g, 'mongodb://<redacted>');

mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
mongoose.connection.on('error', (err) => console.error('MongoDB error:', redact(err.message)));

export async function connectDB() {
  try {
    const conn = await mongoose.connect(env.mongodbUri, {
      dbName: env.mongodbDbName,
      serverSelectionTimeoutMS: 10000,
      // Build indexes automatically in development; in production they are
      // created once by `npm run db:check` (or by hand) instead of on boot.
      autoIndex: !env.isProduction,
    });
    console.log(`MongoDB connected: ${conn.connection.host} / ${conn.connection.name}`);
    return conn;
  } catch (err) {
    // Rethrow without the URI so the password never reaches logs.
    throw new Error(`MongoDB connection failed: ${redact(err.message)}`);
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

// 'connected' | 'disconnected' | 'connecting' | 'disconnecting'
export function getDBState() {
  return mongoose.STATES[mongoose.connection.readyState];
}
