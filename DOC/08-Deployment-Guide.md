# Deployment Guide

In production one Node.js server runs the API and serves the built frontend, so the whole app has one address. The steps below use [Render](https://render.com) with the blueprint in [render.yaml](../render.yaml). Any host that runs Node.js 22.13 or newer behind HTTPS works, see [Other hosts](#other-hosts).

## Before you deploy

- [ ] `npm run ai:ping` in `server` passes with your real AI key.
- [ ] `npm test` in `server` passes. Run `npm run build` in `client` first.
- [ ] **Do not use Gemini's free tier for other people's documents.** Google may use that content to improve its products, and all users share its small daily limit. Use a paid Gemini or OpenAI account.
- [ ] **Set a monthly spending limit in your AI account.** Anyone can register in the app, and every user's uploads and questions are paid by your key.
- [ ] Email works, or users cannot reset their password. Render's free plan [blocks SMTP](https://render.com/docs/free), so Gmail only works on a paid plan. Otherwise use [Brevo](https://www.brevo.com): create an API key and verify a sender address. With your own domain, emails are less likely to land in spam. Test with `npm run email:ping`.
- [ ] You use a separate production database, so tests and real users never mix.

## 1. Prepare the database

Production does not create indexes on startup. Create them once from your computer, in the production database `doc-assistant-prod`. The cluster can be the one you already use.

In PowerShell, in the `server` folder:

```powershell
$env:MONGODB_DB_NAME = "doc-assistant-prod"
npm run db:check       # creates the regular indexes
npm run vector:index   # creates the vector search index and waits until it is ready
Remove-Item Env:MONGODB_DB_NAME
```

Without the vector index, every question about a document fails.

## 2. Create the service on Render

1. Sign in to Render with GitHub, choose **New > Blueprint** and select this repository.
2. Enter the values it asks for:
   - `MONGODB_URI`: the connection string from your `server/.env`. A separate Atlas database user for production is better, so you can revoke it on its own.
   - `OPENAI_API_KEY`: a key made for production. For Gemini, first change this name to `GEMINI_API_KEY` in `render.yaml`.
   - `BREVO_API_KEY` and `EMAIL_FROM`: for password emails, see above.
3. Render generates `JWT_SECRET` itself. Changing it later signs everyone out.

## 3. Let Render reach the database

Atlas refuses unknown addresses, so the first deployment may fail with "MongoDB connection failed". In Render, open the service's **Connect > Outbound** list and add those addresses in Atlas under **Network Access**. Then deploy again. Avoid allowing `0.0.0.0/0`: it lets anyone try to connect.

## 4. Check the live app

1. Open `https://YOUR-APP.onrender.com/api/health`. It should show `"status":"ok"`, `"database":"connected"` and `"ai":"configured"`.
2. Register, upload a PDF, wait for `Ready`, and ask something the PDF answers and something it does not.
3. Refresh the conversation page. It should load again.
4. **Check `TRUST_PROXY`.** The first item of each request line in the logs should be your own public address. If every visitor shows the same address, they share one sign-in limit and can lock each other out. Raise `TRUST_PROXY` by one and check again. Do not set it higher than needed: users could then fake their address and avoid the limits.

## Environment variables

| Variable | Production value |
|---|---|
| `NODE_ENV` | `production`. Turns on the frontend, hides error details |
| `MONGODB_URI` | Secret |
| `MONGODB_DB_NAME` | `doc-assistant-prod` |
| `JWT_SECRET` | Secret, random, at least 32 characters. The example value is refused |
| `OPENAI_API_KEY` or `GEMINI_API_KEY` | Secret |
| `BREVO_API_KEY`, `EMAIL_FROM` | Secret key and verified sender. On hosts that allow SMTP: `SMTP_USER` and `SMTP_PASS` |
| `TRUST_PROXY` | Number of proxies in front of the server, usually `1` |
| `STORAGE_LIMIT_MB` | Optional. What each user can store, 200 by default. Choose it to fit your disk |
| `PORT` | Set by the host |
| `CLIENT_URL` | Only if the frontend runs on another address |

The others are explained in [server/.env.example](../server/.env.example).

## Good to know

- **Uploaded files:** hosts often clear the disk at every restart or deployment, unless you add a persistent disk and point `UPLOAD_DIR` to it. Chat keeps working, because text and embeddings are in MongoDB. You lose the original PDFs, so they can no longer be opened or downloaded, uploads that were still being processed end as `Failed`, and `npm run docs:reindex` cannot process lost files again.
- **Storage:** each text passage takes about 12 KB with its embedding. A free Atlas cluster (512 MB) holds roughly 30,000 to 40,000 passages.
- **One process only:** rate limits and the processing queue are kept in memory. Running several copies of the server needs a shared store first.
- **Free plans** may put the server to sleep when unused, which makes the first visit slow. Check the host's current limits.

## Updates and problems

- **Update:** merge to `main`, then choose **Manual Deploy** in Render. Automatic deployment is off on purpose. If the update adds or changes a database index, first run `npm run db:check` with the production database name, as in the setup above. Without the index on `username`, two users could choose the same one.
- **Undo:** choose **Rollback** on an earlier deployment in Render.
- **A secret leaked:** create a new one at its source (OpenAI or Google, Atlas), update it in Render, then delete the old one. For `JWT_SECRET`, set a new random value.

| Problem | Likely cause |
|---|---|
| "MongoDB connection failed" | Address not allowed in Atlas, or wrong password in `MONGODB_URI` |
| Uploads end as `Failed` | AI key missing, wrong, out of credit or over its daily limit. Restarts also interrupt uploads |
| No password email arrives | Look for "Email could not be sent" in the logs. No such line: check the spam folder |
| "Still being prepared for search" does not go away | Vector index missing, see step 1 |
| "Too many failed sign-in attempts" for everyone | `TRUST_PROXY` too low, see step 4 |
| Page not found instead of the app | The frontend was not built, or `NODE_ENV` is not `production` |

## Other hosts

1. Build: `npm run build` in the repository root.
2. Start: `npm start`, with the variables above.
3. Put HTTPS in front. Browsers are told to use only HTTPS for this address.

To host the frontend separately, build it with `VITE_API_URL=https://your-api.example/api` and set `CLIENT_URL` on the server to the frontend's address. That host must also send every unknown path to `index.html` and set its own security headers.
