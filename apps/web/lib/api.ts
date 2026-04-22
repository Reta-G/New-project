import { SessionUser } from './types';
import { clearStoredUser, saveStoredUser } from './session-storage';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api';
export const SESSION_EVENT = 'zelalem-session-change';

export function getToken() {
  if (typeof window === 'undefined') {
    return null;
  }

    return window.localStorage.getItem('zelalem-token');
}

function extractErrorMessage(payload: string, fallback: string) {
  try {
    const parsed = JSON.parse(payload) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) {
      return parsed.message.join(', ');
    }

    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message;
    }
  } catch {
    // Keep the original text when the response is not JSON.
  }

  return payload || fallback;
}

export async function apiGet<T>(path: string): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      clearSessionToken();
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      throw new Error(`Unauthorized request: ${response.status}`);
    }

    const message = await response.text();
    throw new Error(extractErrorMessage(message, `Request failed: ${response.status}`));
  }

  return (await response.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(extractErrorMessage(message, 'Unable to complete request'));
  }

  return (await response.json()) as T;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(extractErrorMessage(message, 'Unable to complete request'));
  }

  return (await response.json()) as T;
}

export async function apiDownload(path: string): Promise<{ blob: Blob; fileName: string | null }> {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      clearSessionToken();
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      throw new Error(`Unauthorized request: ${response.status}`);
    }

    const message = await response.text();
    throw new Error(extractErrorMessage(message, 'Unable to download file'));
  }

  const contentDisposition = response.headers.get('Content-Disposition');
  const fileNameMatch = contentDisposition?.match(/filename="([^"]+)"/i);

  return {
    blob: await response.blob(),
    fileName: fileNameMatch?.[1] ?? null,
  };
}

export async function loginRequest(email: string, password: string) {
  return apiPost<{ accessToken: string; user: SessionUser }>('/auth/login', {
    email,
    password,
  });
}

export function saveSessionToken(token: string, user: SessionUser) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem('zelalem-token', token);
  saveStoredUser(user);
  document.cookie = `zelalem-token=${token}; path=/; SameSite=Lax`;
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSessionToken() {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem('zelalem-token');
  clearStoredUser();
  document.cookie = 'zelalem-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
  window.dispatchEvent(new Event(SESSION_EVENT));
}
