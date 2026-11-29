export function getHealth(req, res) {
  // Kept flat ({ status: "ok" }) so uptime checks can read it easily.
  res.status(200).json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
