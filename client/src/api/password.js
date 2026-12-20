import api, { tokenStorage } from './client';

// Requests for a code return { requestId, expiresInSeconds, resendAfterSeconds }.
// Turned into moments in time here, so countdowns survive a page refresh.
export function toCodeRequest({ requestId, expiresInSeconds, resendAfterSeconds }) {
  const now = Date.now();
  return { requestId, expiresAt: now + expiresInSeconds * 1000, resendAt: now + resendAfterSeconds * 1000 };
}

// Forgot password. The answer is the same whether or not the email has an account.
export async function requestResetCode(email) {
  const { data } = await api.post('/auth/password/forgot', { email });
  return toCodeRequest(data.data);
}

export async function verifyResetCode(requestId, code) {
  const { data } = await api.post('/auth/password/verify', { requestId, code });
  return data.data.resetToken;
}

export async function resetPassword(resetToken, password) {
  await api.post('/auth/password/reset', { resetToken, password });
}

// Change password while signed in.
export async function requestChangeCode(currentPassword, newPassword) {
  const { data } = await api.post('/auth/password/change', { currentPassword, newPassword });
  return toCodeRequest(data.data);
}

// Every login ends, so the server sends this browser a new token.
export async function confirmChange(requestId, code) {
  const { data } = await api.post('/auth/password/change/confirm', { requestId, code });
  tokenStorage.set(data.data.token);
}
