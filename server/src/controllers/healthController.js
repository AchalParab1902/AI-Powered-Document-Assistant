import { getDBState } from '../config/db.js';

export function getHealth(req, res) {
  const database = getDBState();
  const healthy = database === 'connected';

  // Kept flat ({ status: "ok" }) so uptime checks can read it easily.
  // Returns 503 when the database is down so monitors notice.
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    database,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
