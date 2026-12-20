import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { getDashboard, parseTimeZone, PERIODS } from '../services/dashboardService.js';

// GET /api/dashboard?days=30&timeZone=Europe/Paris
export async function dashboard(req, res) {
  const { days = '30', timeZone = 'UTC' } = req.query;
  if (!PERIODS.map(String).includes(days)) throw ApiError.badRequest(`days must be one of ${PERIODS.join(', ')}`);
  const zone = parseTimeZone(timeZone);
  if (!zone) throw ApiError.badRequest('timeZone is not valid');
  sendSuccess(res, { message: 'Dashboard retrieved', data: await getDashboard({ user: req.user, days: Number(days), timeZone: zone }) });
}
