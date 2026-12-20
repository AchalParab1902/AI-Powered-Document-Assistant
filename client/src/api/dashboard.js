import api from './client';

// Totals, chart data and recent activity. days: 7, 30 or 90.
// See services/dashboardService.js on the server for the shape.
export async function getDashboard(days = 30) {
  const { data } = await api.get('/dashboard', { params: { days, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } });
  return data.data;
}
