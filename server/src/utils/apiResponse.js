// Sends the standard success envelope defined in DOC/05-API-Documentation.md:
// { success: true, message, data }
export function sendSuccess(res, { statusCode = 200, message = 'Operation successful', data = {} } = {}) {
  return res.status(statusCode).json({ success: true, message, data });
}
