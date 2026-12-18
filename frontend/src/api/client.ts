import type {
  AnalyticsOverviewResponse,
  ApplicationListResponse,
  ApplicationOut,
  HealthResponse,
  OfferFiltersResponse,
  OfferListResponse,
  OfferQueryParams,
} from '../types/api';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(
  /\/$/,
  ''
);

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) detail = data.detail;
    } catch {
      // Keep fallback status message.
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/v1/health');
}

export function getOfferFilters(techLimit = 30): Promise<OfferFiltersResponse> {
  return request<OfferFiltersResponse>(`/api/v1/offers/filters?tech_limit=${techLimit}`);
}

export function getOffers(params: OfferQueryParams): Promise<OfferListResponse> {
  const search = new URLSearchParams();

  if (params.q?.trim()) search.set('q', params.q.trim());
  if (params.source) search.set('source', params.source);
  if (params.experience_level) {
    search.set('experience_level', params.experience_level);
  }
  if (params.location?.trim()) search.set('location', params.location.trim());
  if (params.technology) search.set('technology', params.technology);
  if (params.min_salary_pln !== undefined && params.min_salary_pln >= 0) {
    search.set('min_salary_pln', String(params.min_salary_pln));
  }
  if (params.sort) search.set('sort', params.sort);
  if (params.limit !== undefined) search.set('limit', String(params.limit));
  if (params.offset !== undefined) search.set('offset', String(params.offset));

  return request<OfferListResponse>(`/api/v1/offers?${search.toString()}`);
}

export function getApplications(): Promise<ApplicationListResponse> {
  return request<ApplicationListResponse>('/api/v1/applications');
}

export function saveOfferAsApplication(jobOfferId: number): Promise<ApplicationOut> {
  return request<ApplicationOut>('/api/v1/applications', {
    method: 'POST',
    body: JSON.stringify({ job_offer_id: jobOfferId }),
  });
}

export function getAnalyticsOverview(topTechLimit = 10): Promise<AnalyticsOverviewResponse> {
  return request<AnalyticsOverviewResponse>(
    `/api/v1/analytics/overview?top_tech_limit=${topTechLimit}`
  );
}
