import api from './client';

// Keep in step with MAX_UPLOAD_MB on the server. The server always checks
// again; this is only so the user gets an instant message.
export const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) || 10;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

// Fired after an upload or delete, so other parts of the page (the sidebar) refresh.
export const DOCUMENTS_CHANGED_EVENT = 'documents:changed';
export const notifyDocumentsChanged = () => window.dispatchEvent(new Event(DOCUMENTS_CHANGED_EVENT));

// Returns an error message, or null if the file looks fine to send.
export function validatePdfFile(file) {
  if (!file) return 'Please choose a file.';
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return `"${file.name}" is not a PDF. Only PDF files can be uploaded.`;
  if (file.size === 0) return `"${file.name}" is empty.`;
  if (file.size > MAX_UPLOAD_BYTES) return `"${file.name}" is larger than ${MAX_UPLOAD_MB} MB.`;
  return null;
}

export async function listDocuments({ page = 1, limit = 20 } = {}) {
  const { data } = await api.get('/documents', { params: { page, limit } });
  return data.data; // { documents, pagination }
}

// { total, totalSize, byStatus: { Processing, Ready, Failed } }
export async function getDocumentStats() {
  const { data } = await api.get('/documents/stats');
  return data.data;
}

export async function getDocument(id) {
  const { data } = await api.get(`/documents/${id}`);
  return data.data.document;
}

// onProgress receives a number from 0 to 100.
export async function uploadDocument(file, { onProgress } = {}) {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post('/documents/upload', form, {
    // A 10 MB file on a slow connection can take longer than the default 30 s.
    timeout: 5 * 60 * 1000,
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });
  return data.data.document;
}

export async function deleteDocument(id) {
  await api.delete(`/documents/${id}`);
}
