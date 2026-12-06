
import { apiFetch } from './client.js';

function documentsPath(childId) {
  return `/api/children/${childId}/documents`;
}

export function listDocuments(childId, signal) {
  return apiFetch(documentsPath(childId), { signal });
}

export function uploadDocument(childId, file) {
  const body = new FormData();
  body.append('file', file);

  return apiFetch(documentsPath(childId), {
    method: 'POST',
    body,
  });
}

export function downloadDocument(childId, documentId) {
  return apiFetch(
    `${documentsPath(childId)}/${documentId}/download`,
    { responseType: 'blob' }
  );
}
