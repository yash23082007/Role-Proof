import type { CreateCheckInput, Report } from './schemas';

export type CheckSummary = {
  id: string;
  created_at: string;
  updated_at: string;
  status: string;
  stage: string;
  source_count: number;
  role: string | null;
  company: string | null;
  finding_count: number;
  question_count: number;
  attention_count: number;
  claim_count: number;
  highlight: string | null;
  error: string | null;
};

async function send(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(90000), ...init });
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError')
      throw new Error('The request timed out. Check review history before resubmitting.');
    throw new Error('Unable to connect to RoleProof. Check your connection and try again.');
  }
  if (!response.ok) {
    let message = response.status === 413
      ? 'This upload is too large. Try smaller files or paste the relevant text.'
      : response.status >= 500
        ? 'The review service is temporarily unavailable. Try again shortly.'
        : `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = Array.isArray(body.detail)
        ? body.detail.map((entry: { msg: string }) => entry.msg).join(' ')
        : body.detail || message;
    } catch {
      /* keep status */
    }
    throw new Error(message);
  }
  return response;
}

type ServiceStatus = { status: string; mode: 'local' | 'browser'; secure_cookie: boolean; url_fetch_enabled: boolean };
let cachedStatus: { value: ServiceStatus; expiresAt: number } | null = null;
const STATUS_TTL_MS = 5 * 60 * 1000;

export async function getServiceStatus(): Promise<ServiceStatus> {
  if (cachedStatus && Date.now() < cachedStatus.expiresAt) return cachedStatus.value;
  const response = await send('/api/health', { signal: AbortSignal.timeout(12000) });
  const health: ServiceStatus = await response.json();
  if (health.status !== 'ok') throw new Error('The review service is unavailable.');
  if (process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true' &&
    (health.mode !== 'browser' || (location.protocol === 'https:' && !health.secure_cookie))) {
    throw new Error('Private browser history is unavailable. The operator must check the API cookie settings.');
  }
  cachedStatus = { value: health, expiresAt: Date.now() + STATUS_TTL_MS };
  return health;
}

// Check the archive mode before sending documents or opening a hosted archive.
async function requestResponse(path: string, init?: RequestInit): Promise<Response> {
  if (process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true' &&
    (path.startsWith('/api/v1/checks?') || path === '/api/v1/checks' || path === '/api/v1/checks/upload'))
    await getServiceStatus();
  return send(path, init);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await requestResponse(path, init);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function createCheck(input: CreateCheckInput) {
  if (input.files?.length) {
    const form = new FormData();
    form.set('recruiter_message', input.recruiter_message || '');
    form.set('offer_details', input.offer_details || '');
    form.set('retrieve_urls', String(!!input.retrieve_urls));
    if (input.text) form.set('text', input.text);
    if (input.listing_url) form.set('listing_url', input.listing_url);
    if (input.source_urls?.length) form.set('source_urls', input.source_urls.join('\n'));
    for (const file of input.files) form.append('files', file);
    return request<Report>('/api/v1/checks/upload', { method: 'POST', body: form });
  }
  return request<Report>('/api/v1/checks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recruiter_message: input.recruiter_message,
      offer_details: input.offer_details,
      retrieve_urls: !!input.retrieve_urls,
      text: input.text || '',
      listing_url: input.listing_url || null,
      source_urls: input.source_urls || [],
    }),
  });
}

export async function getCheck(id: string) {
  if (process.env.NEXT_PUBLIC_BROWSER_HISTORY === 'true') await getServiceStatus();
  return request<Report>(`/api/v1/runs/${encodeURIComponent(id)}`);
}
export const getRunEvents = (id: string, after = 0) =>
  request<{
    items: Array<{ id: number; status: string; stage: string; created_at: string }>;
    next: number;
  }>(`/api/v1/runs/${encodeURIComponent(id)}/events?after=${after}`);
export const listChecks = () => request<CheckSummary[]>('/api/v1/checks');
export async function listChecksPaged(
  params: { limit?: number; offset?: number; q?: string; sort?: string } = {},
): Promise<{ items: CheckSummary[]; total: number }> {
  const query = new URLSearchParams();
  if (params.sort) query.set('sort', params.sort);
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
export const updateClaim = (id: string, label: string, value: string) =>
  request<Report>(
    `/api/v1/checks/${encodeURIComponent(id)}/claims/${encodeURIComponent(
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
    )}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, value }),
    },
  );
export const deleteCheck = (id: string) =>
  request<void>(`/api/v1/checks/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const submitFeedback = (
  id: string,
  kind: 'useful' | 'incorrect_match' | 'could_not_verify',
  note = '',
) =>
  request<{ id: string; run_id: string; kind: string; created_at: string }>(
    `/api/v1/checks/${encodeURIComponent(id)}/feedback`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, note }),
    },
  );
export const exportUrl = (id: string, format: 'json' | 'csv') =>
  `/api/v1/checks/${encodeURIComponent(id)}/export.${format}`;
