import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import env from './config/env.js';
import apiRoutes from './routes/index.js';
import notFound from './middlewares/notFound.js';
import errorHandler from './middlewares/errorHandler.js';

// Builds the Express app without starting it, so tests can import it.
const app = express();

// Logger goes first so it also records requests that fail in later middleware
// (for example, malformed JSON bodies).
app.use(morgan(env.isProduction ? 'combined' : 'dev'));
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api', apiRoutes);

// These two must come last.
app.use(notFound);
app.use(errorHandler);

export default app;
