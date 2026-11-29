# Backend Server (Node.js & Express)

Express 5 REST API for the AI-Powered Document Assistant. Later phases add MongoDB models, JWT auth, PDF ingestion and the OpenAI RAG pipeline.

## Setup

```bash
cd server
npm install
cp .env.example .env   # then edit values
npm run dev            # starts with nodemon on http://localhost:5000
```

Check it works: `GET http://localhost:5000/api/health` → `{ "status": "ok", ... }`

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start with auto-restart on file changes (nodemon) |
| `npm start` | Start with plain Node (production) |

## Folder structure

```
src/
├── server.js          # Starts the HTTP server, handles shutdown
├── app.js             # Express app: middleware, routes, error handling
├── config/env.js      # Reads environment variables in one place
├── routes/            # URL → controller mapping (mounted under /api)
├── controllers/       # Request handlers: read req, call services, send res
├── services/          # Business logic (PDF, chunking, OpenAI, vector search)
├── models/            # Mongoose schemas (Phase 5)
├── middlewares/       # notFound, errorHandler; later auth and upload
└── utils/             # ApiError, response helpers
```

## Response format

- Success: `{ "success": true, "message": "...", "data": {} }`. Use `sendSuccess()` from `utils/apiResponse.js`.
- Error: `{ "success": false, "message": "...", "error": {} }`. Throw `ApiError` (for example `throw ApiError.notFound('Document not found')`) and the central error handler formats it.

The health route returns a flat `{ status: "ok" }` on purpose, so uptime monitors can read it easily.
