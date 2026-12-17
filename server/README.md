# Backend Server (Node.js & Express)

Express 5 REST API for the AI-Powered Document Assistant, backed by MongoDB Atlas through Mongoose, with JWT authentication. Later phases add PDF ingestion and the OpenAI RAG pipeline.

## Setup

```bash
cd server
npm install
cp .env.example .env   # then fill in MONGODB_URI and JWT_SECRET
npm run db:check       # checks the Atlas connection, indexes and models
npm run auth:check     # checks register / login / me end to end
npm run dev            # starts with nodemon on http://localhost:5000
```

The server will not start without `MONGODB_URI` and a `JWT_SECRET` of at least 32 characters.

Check it works: `GET http://localhost:5000/api/health` → `{ "status": "ok", "database": "connected", ... }`

### MongoDB Atlas

1. Create a free M0 cluster.
2. Under **Database Access**, add a database user. This is not your Atlas login.
3. Under **Network Access**, allow your IP address.
4. Under **Connect → Drivers**, copy the connection string into `MONGODB_URI` in `.env`. Replace the username and password, and remove the `< >` brackets.

Data goes into the `doc-assistant` database, or whatever `MONGODB_DB_NAME` is set to, even if the URI names a different one. The server will not start without `MONGODB_URI`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start with auto-restart on file changes (nodemon) |
| `npm start` | Start with plain Node (production) |
| `npm run db:check` | Ping Atlas, build indexes, test model validation, and save then delete a temporary user |
| `npm run auth:check` | Run 21 end-to-end auth checks on a random port (temporary user, always deleted) |
| `npm run docs:check` | Run 36 end-to-end document checks: upload validation, ownership, pagination, stats, delete (temporary users and files, always deleted) |

## Authentication

| Method | Endpoint | Access | Body | Success |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` | `201` `{ user, token }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200` `{ user, token }` |
| `GET` | `/api/auth/me` | Bearer token | | `200` `{ user }` |

- **Passwords:** hashed with bcrypt (`bcryptjs`, cost 12). They must be 8 characters to 72 bytes, since bcrypt ignores anything past 72 bytes.
- **Tokens:** HS256 JWTs carrying only `{ userId }`, valid for `JWT_EXPIRES_IN`.
- **Login errors:** a wrong password and an unknown email return the same `401 Invalid email or password` and take the same time, so attackers can't use login to find out which emails are registered.
- **Duplicate email:** returns `409`. Invalid input returns `400` with per-field messages in `error.details`.
- **Protecting a route:** add the `protect` middleware from `middlewares/authMiddleware.js`. It sets `req.user` and rejects missing, tampered, expired or unsigned tokens, and tokens for deleted users, with `401`:
  ```js
  router.get('/documents', protect, listDocuments);
  // then always scope queries: Document.find({ userId: req.user._id })
  ```

## Documents

All routes need a Bearer token and only ever see the logged-in user's own documents.

| Method | Endpoint | Body / query | Success |
|---|---|---|---|
| `POST` | `/api/documents/upload` | `multipart/form-data`, one PDF in field `file` | `201` `{ document }` with `status: "Processing"` |
| `GET` | `/api/documents` | `?page=1&limit=20` (limit max 50), newest first | `200` `{ documents, pagination: { page, limit, total, totalPages } }` |
| `GET` | `/api/documents/stats` | | `200` `{ total, totalSize, byStatus: { Processing, Ready, Failed } }` |
| `GET` | `/api/documents/:id` | | `200` `{ document }` |
| `GET` | `/api/documents/:id/status` | | `200` `{ id, status, errorMessage }` |
| `DELETE` | `/api/documents/:id` | | `200`, removes the record, its chunks and embeddings, and the file |

- **Validation:** the file must be sent as `application/pdf`, end in `.pdf`, and actually start with the PDF signature `%PDF-`. Anything else is `400`. Files over `MAX_UPLOAD_MB` (default 10) are `413`. Rejected files are never kept on disk.
- **Storage:** files are saved in `UPLOAD_DIR` (default `server/uploads/`, git-ignored) under a random name. The user's file name is only stored in the database, and the server path is never sent to clients.
- **Ownership:** another user's document, a deleted one and a malformed id all return the same `404`, so ids cannot be probed.
- **Status:** uploads stay `Processing` until text extraction (Phase 8) and embeddings (Phase 11) are added.

## Folder structure

```
src/
├── server.js          # Connects to MongoDB, then starts the HTTP server
├── app.js             # Express app: middleware, routes, error handling
├── config/
│   ├── env.js         # Reads environment variables in one place
│   └── db.js          # MongoDB connect/disconnect, connection state
├── routes/            # URL → controller mapping (mounted under /api)
├── controllers/       # Request handlers: read req, call services, send res
├── services/          # Business logic: authService (hashing, JWT); later PDF, OpenAI, vector search
├── models/            # Mongoose schemas (import from models/index.js)
├── middlewares/       # notFound, errorHandler, authMiddleware (protect), uploadMiddleware (uploadPdf)
└── utils/             # ApiError, response helpers, input validators
scripts/
├── dbCheck.js         # npm run db:check
└── authCheck.js       # npm run auth:check
```

## Data models

Defined in `src/models/`, following [DOC/04-Database-Design.md](../DOC/04-Database-Design.md).

| Model | Collection | Indexes | Notes |
|---|---|---|---|
| `User` | `users` | `email` (unique) | `passwordHash` is never returned unless asked for, and is removed from JSON |
| `Document` | `documents` | `userId, createdAt` | `status`: `Processing` → `Ready` / `Failed`; PDF only |
| `DocumentChunk` | `documentchunks` | `documentId`; `userId, documentId` | `embedding` must have exactly 1536 numbers and is left out of normal queries |
| `ChatSession` | `chatsessions` | `userId, updatedAt` | `relatedDocumentIds` is an array, though v1 uses one document |
| `ChatMessage` | `chatmessages` | `sessionId, createdAt` | `role`: user / assistant / system; `sourceReferences` holds citations |

Every query on documents, chunks, sessions or messages must include the owner's `userId`. The Atlas Vector Search index on `embedding` is created in Phase 12.

## Response format

- Success: `{ "success": true, "message": "...", "data": {} }`. Use `sendSuccess()` from `utils/apiResponse.js`.
- Error: `{ "success": false, "message": "...", "error": {} }`. Throw `ApiError` (for example `throw ApiError.notFound('Document not found')`) and the central error handler formats it.

The health route returns a flat `{ status, database }` on purpose, so uptime monitors can read it easily. It returns `503` with `status: "degraded"` when the database is not connected.
