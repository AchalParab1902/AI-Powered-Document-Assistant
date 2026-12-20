import api, { tokenStorage } from './client';
import { toCodeRequest } from './password';

// Email address: request a code, sent to the new address, then confirm it.
export async function requestEmailCode(email, currentPassword) {
  const { data } = await api.post('/auth/email/change', { email, currentPassword });
  return toCodeRequest(data.data);
}

// Returns the updated user.
export async function confirmEmail(requestId, code) {
  const { data } = await api.post('/auth/email/change/confirm', { requestId, code });
  return data.data.user;
}

// changes: { theme } or { notifications: { documentReady, documentFailed, email, security } }
export const updateSettings = (changes) => api.patch('/profile/settings', changes);

// { id, device, kind, createdAt, lastActiveAt, isCurrent }, most recently active first
export async function listDevices() {
  const { data } = await api.get('/auth/sessions');
  return data.data.sessions;
}

export const signOutDevice = (id) => api.delete(`/auth/sessions/${id}`);
export const signOutEverywhere = () => api.post('/auth/logout-all');
export const deleteAccount = (password, confirmation) => api.post('/profile/delete', { password, confirmation }, { timeout: 120_000 });

// After these, this browser is signed out too. Loading the page again also
// clears everything the app still has in memory.
const NOTICE_KEY = 'docAssistant.signInNotice';
export function leaveAccount(notice) {
  tokenStorage.clear();
  sessionStorage.setItem(NOTICE_KEY, notice);
  window.location.replace('/login');
}
export const signInNotice = {
  read: () => sessionStorage.getItem(NOTICE_KEY),
  clear: () => sessionStorage.removeItem(NOTICE_KEY),
};
