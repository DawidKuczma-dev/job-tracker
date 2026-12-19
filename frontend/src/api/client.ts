import type {
  AnalyticsOverviewResponse,
  ApplicationCreatePayload,
  ApplicationListResponse,
  ApplicationOut,
  ApplicationUpdatePayload,
  HealthResponse,
  OfferFiltersResponse,
  OfferListResponse,
  OfferQueryParams,
} from '../types/api';
import * as demoClient from './demoClient';
import { ApiError } from './errors';

export { ApiError };
export { resetDemoData } from './demoClient';

export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(
  /\/$/,
  ''
);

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
      const data = (await response.json()) as {
        detail?: string | Array<{ msg?: string }>;
      };
      if (typeof data.detail === 'string') {
        detail = data.detail;
      } else if (Array.isArray(data.detail) && data.detail.length > 0) {
        const firstMsg = data.detail[0]?.msg;
        if (typeof firstMsg === 'string') detail = firstMsg;
      }
    } catch {
      // Keep fallback status message.
    }
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export function getHealth(): Promise<HealthResponse> {
  if (IS_DEMO_MODE) return demoClient.getHealth();
  return request<HealthResponse>('/api/v1/health');
}

export function getOfferFilters(techLimit = 30): Promise<OfferFiltersResponse> {
  if (IS_DEMO_MODE) return demoClient.getOfferFilters(techLimit);
  return request<OfferFiltersResponse>(`/api/v1/offers/filters?tech_limit=${techLimit}`);
}

export function getOffers(params: OfferQueryParams): Promise<OfferListResponse> {
  if (IS_DEMO_MODE) return demoClient.getOffers(params);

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
  if (IS_DEMO_MODE) return demoClient.getApplications();
  return request<ApplicationListResponse>('/api/v1/applications');
}

export function saveOfferAsApplication(jobOfferId: number): Promise<ApplicationOut> {
  if (IS_DEMO_MODE) return demoClient.saveOfferAsApplication(jobOfferId);
  return request<ApplicationOut>('/api/v1/applications', {
    method: 'POST',
    body: JSON.stringify({ job_offer_id: jobOfferId }),
  });
}

export function createApplication(payload: ApplicationCreatePayload): Promise<ApplicationOut> {
  if (IS_DEMO_MODE) return demoClient.createApplication(payload);
  return request<ApplicationOut>('/api/v1/applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateApplication(
  applicationId: number,
  payload: ApplicationUpdatePayload
): Promise<ApplicationOut> {
  if (IS_DEMO_MODE) return demoClient.updateApplication(applicationId, payload);
  return request<ApplicationOut>(`/api/v1/applications/${applicationId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteApplication(applicationId: number): Promise<void> {
  if (IS_DEMO_MODE) return demoClient.deleteApplication(applicationId);
  return request<void>(`/api/v1/applications/${applicationId}`, {
    method: 'DELETE',
  });
}

export function getAnalyticsOverview(topTechLimit = 10): Promise<AnalyticsOverviewResponse> {
  if (IS_DEMO_MODE) return demoClient.getAnalyticsOverview(topTechLimit);
  return request<AnalyticsOverviewResponse>(
    `/api/v1/analytics/overview?top_tech_limit=${topTechLimit}`
  );
}
