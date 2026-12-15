import type { CreateCheckInput, Report } from './schemas';

export type CheckSummary = {
  id: string;
  created_at: string;
  updated_at: string;
  status: string;
  stage: string;
  source_count: number;
  error: string | null;
};

async function requestResponse(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, { ...init, cache: 'no-store' });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try { const body = await response.json(); message = body.detail || message; } catch { /* keep status */ }
    throw new Error(message);
  }
  return response;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await requestResponse(path, init);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function createCheck(input: CreateCheckInput) {
  if (input.files?.length) {
    const form = new FormData();
    if (input.text) form.set('text', input.text);
    if (input.listing_url) form.set('listing_url', input.listing_url);
    if (input.source_urls?.length) form.set('source_urls', input.source_urls.join('\n'));
    for (const file of input.files) form.append('files', file);
    return request<Report>('/api/v1/checks/upload', { method: 'POST', body: form });
  }
  return request<Report>('/api/v1/checks', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: input.text || '', listing_url: input.listing_url || null, source_urls: input.source_urls || [] }),
  });
}

export const getCheck = (id: string) => request<Report>(`/api/v1/runs/${encodeURIComponent(id)}`);
export const getRunEvents = (id: string, after = 0) => request<{ items: Array<{ id: number; status: string; stage: string; created_at: string }>; next: number }>(`/api/v1/runs/${encodeURIComponent(id)}/events?after=${after}`);
export const listChecks = () => request<CheckSummary[]>('/api/v1/checks');
export async function listChecksPaged(params: { limit?: number; offset?: number; q?: string } = {}): Promise<{ items: CheckSummary[]; total: number }> {
  const query = new URLSearchParams();
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  if (params.offset !== undefined) query.set('offset', String(params.offset));
  if (params.q?.trim()) query.set('q', params.q.trim());
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await requestResponse(`/api/v1/checks${suffix}`);
  const items = (await response.json()) as CheckSummary[];
  const rawTotal = response.headers.get('X-Total-Count');
  const total = rawTotal ? Number(rawTotal) : items.length;
  return { items, total: Number.isFinite(total) ? total : items.length };
}
export const updateClaim = (id: string, label: string, value: string) => request<Report>(`/api/v1/checks/${encodeURIComponent(id)}/claims/${encodeURIComponent(label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))}`, {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label, value }),
});
export const deleteCheck = (id: string) => request<void>(`/api/v1/checks/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const submitFeedback = (id: string, kind: 'useful' | 'incorrect_match' | 'could_not_verify', note = '') =>
  request<{ id: string; run_id: string; kind: string; created_at: string }>(`/api/v1/checks/${encodeURIComponent(id)}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, note }),
  });
export const exportUrl = (id: string, format: 'json' | 'csv') => `/api/v1/checks/${encodeURIComponent(id)}/export.${format}`;
