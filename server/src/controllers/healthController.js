import { getDBState } from '../config/db.js';
import { isAiConfigured } from '../services/aiService.js';

export function getHealth(req, res) {
  const database = getDBState();
  const healthy = database === 'connected';

  // Kept flat ({ status: "ok" }) so uptime checks can read it easily.
  // Returns 503 when the database is down so monitors notice.
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    database,
    // Whether a key is set; says nothing about whether it is valid (that costs a request).
    ai: isAiConfigured() ? 'configured' : 'not_configured',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
