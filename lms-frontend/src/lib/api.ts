import axios, { AxiosError, type AxiosInstance } from 'axios';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000/api/v1';

export interface ApiEnvelope<T> {
  message: string;
  data: T;
}

export interface UserProfile {
  phone: string | null;
  photo_url: string | null;
  bio: string | null;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  profile?: UserProfile | null;
  created_at?: string;
  updated_at?: string;
}

export interface LoginResponse {
  token: string;
  token_type: string;
  user: AuthUser;
  roles: string[];
}

export const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('lms_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError<{ message?: string; errors?: Record<string, string[]> }>) => {
    const status = error.response?.status ?? 0;
    const serverMessage = error.response?.data?.message;

    if (status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('lms_token');
      localStorage.removeItem('lms_user');
      localStorage.removeItem('lms_roles');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.replace('/login');
      }
    }

    return Promise.reject({
      status,
      message: serverMessage ?? error.message ?? 'Terjadi kesalahan jaringan.',
      errors: error.response?.data?.errors ?? null,
    });
  }
);

/** Download private file via authorized Bearer token endpoint and trigger browser save. */
export async function downloadPrivateFile(path: string, filename: string): Promise<void> {
  const res = await api.get<Blob>(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface AiReference {
  material_id: number;
  material_title: string;
  classroom_id: number;
  score: number;
}

export interface StreamCallbacks {
  onReferences?: (refs: AiReference[]) => void;
  onDelta?: (text: string) => void;
  onDone?: (message: unknown) => void;
}

/** Stream AI chat response via SSE (POST /ai/conversations/:id/messages). */
export async function streamAiMessage(
  conversationId: number,
  message: string,
  callbacks: StreamCallbacks
): Promise<void> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('lms_token') : null;
  const res = await fetch(`${API_URL}/ai/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, stream: true }),
  });

  if (!res.ok) {
    let errMsg = `Gagal menghubungi AI (HTTP ${res.status}).`;
    try {
      const json = (await res.json()) as { message?: string };
      if (json.message) errMsg = json.message;
    } catch {
      // ignore non-json
    }
    throw new Error(errMsg);
  }

  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      let eventName = 'message';
      let dataRaw = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
      }
      if (!dataRaw) continue;
      try {
        const parsed = JSON.parse(dataRaw);
        if (eventName === 'references') callbacks.onReferences?.(parsed.references ?? []);
        else if (eventName === 'delta') callbacks.onDelta?.(parsed.text ?? '');
        else if (eventName === 'done') callbacks.onDone?.(parsed.message);
      } catch {
        // ignore partial json
      }
    }
  }
}

export default api;
