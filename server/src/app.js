import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import apiRoutes from './routes/index.js';
import { apiLimit } from './middlewares/rateLimit.js';
import notFound from './middlewares/notFound.js';
import errorHandler from './middlewares/errorHandler.js';

// Builds the Express app without starting it, so tests can import it.
const app = express();

app.set('trust proxy', env.trustProxy);

// Logger goes first so it also records requests that fail in later middleware
// (for example, malformed JSON bodies).
app.use(morgan(env.isProduction ? 'combined' : 'dev'));

// Security headers. The content policy only allows the app's own files, so an
// injected script could not run or send the login token elsewhere.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
    // Only for this address: other sites on the same domain may not use HTTPS.
    strictTransportSecurity: { includeSubDomains: false },
  }),
);

app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use('/api', apiLimit);
app.use(express.json({ limit: '1mb' }));

// Answers contain private data, so nothing between server and user may store them.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api', apiRoutes);

// In production this server also serves the built frontend, so the whole app
// runs on one address. In development Vite does that.
const indexFile = path.join(env.clientDist, 'index.html');
if (env.isProduction && fs.existsSync(indexFile)) {
  // File names in assets/ contain a hash of the content, so they never change.
  app.use('/assets', express.static(path.join(env.clientDist, 'assets'), { immutable: true, maxAge: '1y', index: false, redirect: false }));
  app.use(express.static(env.clientDist, { index: false, redirect: false }));
  // Every other page address, such as /chat/123, is handled by the frontend.
  app.use((req, res, next) => {
    const isPage = ['GET', 'HEAD'].includes(req.method) && !/^\/(api|assets)(\/|$)/.test(req.path) && req.accepts('html');
    if (!isPage) return next();
    res.set('Cache-Control', 'no-cache'); // so a new version is picked up at once
    return res.sendFile(indexFile);
  });
}

// These two must come last.
app.use(notFound);
app.use(errorHandler);

export default app;
