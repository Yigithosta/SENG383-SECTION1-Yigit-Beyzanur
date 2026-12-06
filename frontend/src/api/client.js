
import { getToken } from '../auth/tokenStorage.js';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

export async function apiFetch(
  path,
  {
    method = 'GET',
    body,
    signal,
    auth = true,
    responseType = 'json',
  } = {}
) {
  const isFormData =
    typeof FormData !== 'undefined' &&
    body instanceof FormData;

  const headers = {
    Accept: responseType === 'blob'
      ? '*/*'
      : 'application/json',
  };

  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  const token = auth ? getToken() : null;

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;

  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined
        ? undefined
        : isFormData
          ? body
          : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;

    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Sunucuya ulaşılamıyor. Backend çalışıyor mu?'
    );
  }

  if (res.status === 204) {
    return null;
  }

  if (res.ok && responseType === 'blob') {
    return res.blob();
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token) {
      onUnauthorized?.();
    }

    throw new ApiError(
      res.status,
      data?.error?.code ?? 'HTTP_ERROR',
      data?.error?.message ??
        `İstek başarısız oldu (${res.status}).`
    );
  }

  return data;
}
