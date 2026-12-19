import type {
  AnalyticsOverviewResponse,
  ApplicationCreatePayload,
  ApplicationFunnel,
  ApplicationListResponse,
  ApplicationOut,
  ApplicationStatus,
  ApplicationUpdatePayload,
  HealthResponse,
  OfferFiltersResponse,
  OfferListResponse,
  OfferOut,
  OfferQueryParams,
  SourceStats,
  TechnologyStats,
} from '../types/api';
import { ApiError } from './errors';
import { DEMO_OFFERS, INITIAL_DEMO_APPLICATIONS } from './mockData';

const STORAGE_KEY = 'job-tracker-demo-applications-v1';
const EXPERIENCE_ORDER = ['intern', 'junior', 'mid'];
const APPLIED_STATUSES: ReadonlySet<ApplicationStatus> = new Set(['applied', 'interview', 'offer']);

let memoryFallback: ApplicationOut[] | null = null;

function cloneApplications(items: ApplicationOut[]): ApplicationOut[] {
  return items.map((item) => ({ ...item }));
}

function loadApplications(): ApplicationOut[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as ApplicationOut[];
      }
    }
  } catch {
    if (memoryFallback !== null) {
      return cloneApplications(memoryFallback);
    }
  }

  const seeded = cloneApplications(INITIAL_DEMO_APPLICATIONS);
  memoryFallback = cloneApplications(seeded);
  return seeded;
}

function saveApplications(items: ApplicationOut[]): void {
  memoryFallback = cloneApplications(items);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage unavailable; keep changes in memory for this session.
  }
}

export function resetDemoData(): ApplicationOut[] {
  const seeded = cloneApplications(INITIAL_DEMO_APPLICATIONS);
  memoryFallback = cloneApplications(seeded);
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  return seeded;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeUrl(value: string | null | undefined): string | null {
  const trimmed = normalizeOptionalText(value);
  if (trimmed === null) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ApiError(422, 'URL must be a valid http(s) address');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError(422, 'URL must start with http:// or https://');
  }

  return trimmed;
}

function validateSalaryRange(min: number | null, max: number | null): void {
  if (min !== null && min < 0) {
    throw new ApiError(422, 'Minimum salary cannot be negative');
  }
  if (max !== null && max < 0) {
    throw new ApiError(422, 'Maximum salary cannot be negative');
  }
  if (min !== null && max !== null && min > max) {
    throw new ApiError(422, 'Minimum salary cannot exceed maximum salary');
  }
}

function avgOfferSalaryPln(offer: OfferOut): number | null {
  if (offer.salary_min_pln !== null && offer.salary_max_pln !== null) {
    return (offer.salary_min_pln + offer.salary_max_pln) / 2;
  }
  return offer.salary_min_pln ?? offer.salary_max_pln;
}

function compareNullableNumber(
  a: number | null,
  b: number | null,
  direction: 'asc' | 'desc'
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return direction === 'asc' ? a - b : b - a;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export async function getHealth(): Promise<HealthResponse> {
  return { status: 'ok', database: 'demo-local' };
}

export async function getOfferFilters(techLimit = 30): Promise<OfferFiltersResponse> {
  const sources = [...new Set(DEMO_OFFERS.map((offer) => offer.source))].sort((a, b) =>
    a.localeCompare(b)
  );

  const levelSet = new Set(
    DEMO_OFFERS.map((offer) => offer.experience_level).filter(
      (level): level is string => level !== null
    )
  );
  const experienceLevels = [
    ...EXPERIENCE_ORDER.filter((level) => levelSet.has(level)),
    ...[...levelSet]
      .filter((level) => !EXPERIENCE_ORDER.includes(level))
      .sort((a, b) => a.localeCompare(b)),
  ];

  const techCounts = new Map<string, number>();
  for (const offer of DEMO_OFFERS) {
    for (const tech of offer.technologies) {
      techCounts.set(tech, (techCounts.get(tech) ?? 0) + 1);
    }
  }

  const technologies = [...techCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, techLimit)
    .map(([name]) => name);

  return {
    sources,
    experience_levels: experienceLevels,
    technologies,
  };
}

export async function getOffers(params: OfferQueryParams): Promise<OfferListResponse> {
  const query = params.q?.trim().toLowerCase() ?? '';
  const locationFilter = params.location?.trim().toLowerCase() ?? '';
  const techFilter = params.technology?.trim().toLowerCase() ?? '';

  const filtered = DEMO_OFFERS.filter((offer) => {
    if (query) {
      const haystack = [
        offer.title,
        offer.company_name,
        offer.location ?? '',
        ...offer.technologies,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (params.source && offer.source.toLowerCase() !== params.source.toLowerCase()) {
      return false;
    }

    if (params.experience_level && offer.experience_level !== params.experience_level) {
      return false;
    }

    if (locationFilter && !(offer.location ?? '').toLowerCase().includes(locationFilter)) {
      return false;
    }

    if (techFilter && !offer.technologies.some((tech) => tech.toLowerCase() === techFilter)) {
      return false;
    }

    if (params.min_salary_pln !== undefined && params.min_salary_pln >= 0) {
      const topSalary = offer.salary_max_pln ?? offer.salary_min_pln;
      if (topSalary === null || topSalary < params.min_salary_pln) {
        return false;
      }
    }

    return true;
  });

  const sort = params.sort ?? 'newest';
  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'salary_desc') {
      return (
        compareNullableNumber(
          a.salary_max_pln ?? a.salary_min_pln,
          b.salary_max_pln ?? b.salary_min_pln,
          'desc'
        ) || b.id - a.id
      );
    }

    if (sort === 'salary_asc') {
      return (
        compareNullableNumber(
          a.salary_min_pln ?? a.salary_max_pln,
          b.salary_min_pln ?? b.salary_max_pln,
          'asc'
        ) || b.id - a.id
      );
    }

    const timeA = a.published_at ? Date.parse(a.published_at) : null;
    const timeB = b.published_at ? Date.parse(b.published_at) : null;
    return compareNullableNumber(timeA, timeB, 'desc') || b.id - a.id;
  });

  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;

  return {
    items: sorted.slice(offset, offset + limit).map((offer) => ({
      ...offer,
      technologies: [...offer.technologies],
    })),
    total: sorted.length,
    limit,
    offset,
  };
}

export async function getApplications(): Promise<ApplicationListResponse> {
  const items = loadApplications().sort(
    (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id
  );
  return {
    items: cloneApplications(items),
    total: items.length,
  };
}

export async function saveOfferAsApplication(jobOfferId: number): Promise<ApplicationOut> {
  const offer = DEMO_OFFERS.find((item) => item.id === jobOfferId);
  if (!offer) {
    throw new ApiError(404, 'Offer not found');
  }

  const apps = loadApplications();
  if (apps.some((app) => app.job_offer_id === jobOfferId)) {
    throw new ApiError(409, 'This offer is already saved in your applications');
  }

  const now = new Date().toISOString();
  const nextId = apps.reduce((max, app) => Math.max(max, app.id), 0) + 1;
  const created: ApplicationOut = {
    id: nextId,
    job_offer_id: offer.id,
    company_name: offer.company_name,
    title: offer.title,
    source: offer.source,
    url: offer.url,
    status: 'saved',
    salary_min_pln: offer.salary_min_pln,
    salary_max_pln: offer.salary_max_pln,
    cv_version: null,
    notes: null,
    applied_at: null,
    created_at: now,
    updated_at: now,
  };

  apps.push(created);
  saveApplications(apps);
  return { ...created };
}

export async function createApplication(
  payload: ApplicationCreatePayload
): Promise<ApplicationOut> {
  const companyName = payload.company_name.trim();
  const title = payload.title.trim();
  if (!companyName) {
    throw new ApiError(422, 'Company name is required');
  }
  if (!title) {
    throw new ApiError(422, 'Title is required');
  }

  const salaryMin = payload.salary_min_pln ?? null;
  const salaryMax = payload.salary_max_pln ?? null;
  validateSalaryRange(salaryMin, salaryMax);

  const status: ApplicationStatus = payload.status ?? 'saved';
  const now = new Date().toISOString();
  const apps = loadApplications();
  const nextId = apps.reduce((max, app) => Math.max(max, app.id), 0) + 1;

  const created: ApplicationOut = {
    id: nextId,
    job_offer_id: null,
    company_name: companyName,
    title,
    source: normalizeOptionalText(payload.source) ?? 'manual',
    url: normalizeUrl(payload.url),
    status,
    salary_min_pln: salaryMin,
    salary_max_pln: salaryMax,
    cv_version: normalizeOptionalText(payload.cv_version),
    notes: normalizeOptionalText(payload.notes),
    applied_at: APPLIED_STATUSES.has(status) ? now : null,
    created_at: now,
    updated_at: now,
  };

  apps.push(created);
  saveApplications(apps);
  return { ...created };
}

export async function updateApplication(
  applicationId: number,
  payload: ApplicationUpdatePayload
): Promise<ApplicationOut> {
  const apps = loadApplications();
  const index = apps.findIndex((app) => app.id === applicationId);
  if (index === -1) {
    throw new ApiError(404, 'Application not found');
  }

  const current = apps[index];
  const next: ApplicationOut = { ...current };

  if (payload.company_name !== undefined) {
    const trimmed = payload.company_name.trim();
    if (!trimmed) {
      throw new ApiError(422, 'Company name is required');
    }
    next.company_name = trimmed;
  }

  if (payload.title !== undefined) {
    const trimmed = payload.title.trim();
    if (!trimmed) {
      throw new ApiError(422, 'Title is required');
    }
    next.title = trimmed;
  }

  if (payload.source !== undefined) {
    next.source = normalizeOptionalText(payload.source) ?? 'manual';
  }

  if (payload.url !== undefined) {
    next.url = normalizeUrl(payload.url);
  }

  if (payload.salary_min_pln !== undefined) {
    next.salary_min_pln = payload.salary_min_pln;
  }

  if (payload.salary_max_pln !== undefined) {
    next.salary_max_pln = payload.salary_max_pln;
  }

  validateSalaryRange(next.salary_min_pln, next.salary_max_pln);

  if (payload.cv_version !== undefined) {
    next.cv_version = normalizeOptionalText(payload.cv_version);
  }

  if (payload.notes !== undefined) {
    next.notes = normalizeOptionalText(payload.notes);
  }

  const now = new Date().toISOString();
  if (payload.status !== undefined) {
    next.status = payload.status;
    if (APPLIED_STATUSES.has(payload.status) && next.applied_at === null) {
      next.applied_at = now;
    }
  }

  next.updated_at = now;
  apps[index] = next;
  saveApplications(apps);
  return { ...next };
}

export async function deleteApplication(applicationId: number): Promise<void> {
  const apps = loadApplications();
  const next = apps.filter((app) => app.id !== applicationId);
  if (next.length === apps.length) {
    throw new ApiError(404, 'Application not found');
  }
  saveApplications(next);
}

export async function getAnalyticsOverview(topTechLimit = 10): Promise<AnalyticsOverviewResponse> {
  const totalOffers = DEMO_OFFERS.length;
  const totalCompanies = new Set(DEMO_OFFERS.map((offer) => offer.company_name.toLowerCase())).size;

  const salaryValues: number[] = [];
  const bySourceMap = new Map<string, { offers: number; salaries: number[] }>();
  const techCounts = new Map<string, number>();

  for (const offer of DEMO_OFFERS) {
    const avg = avgOfferSalaryPln(offer);
    if (avg !== null) {
      salaryValues.push(avg);
    }

    const sourceEntry = bySourceMap.get(offer.source) ?? { offers: 0, salaries: [] };
    sourceEntry.offers += 1;
    if (avg !== null) {
      sourceEntry.salaries.push(avg);
    }
    bySourceMap.set(offer.source, sourceEntry);

    for (const tech of offer.technologies) {
      techCounts.set(tech, (techCounts.get(tech) ?? 0) + 1);
    }
  }

  const offersWithSalary = salaryValues.length;
  const avgSalaryPln =
    offersWithSalary > 0
      ? Math.round(salaryValues.reduce((sum, val) => sum + val, 0) / offersWithSalary)
      : null;

  const bySource: SourceStats[] = [...bySourceMap.entries()]
    .map(([source, entry]) => ({
      source,
      offers: entry.offers,
      with_salary: entry.salaries.length,
      with_salary_pct: entry.offers > 0 ? round1((entry.salaries.length / entry.offers) * 100) : 0,
      avg_salary_pln:
        entry.salaries.length > 0
          ? Math.round(entry.salaries.reduce((sum, val) => sum + val, 0) / entry.salaries.length)
          : null,
    }))
    .sort((a, b) => b.offers - a.offers || a.source.localeCompare(b.source));

  const topTechnologies: TechnologyStats[] = [...techCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topTechLimit)
    .map(([name, offers]) => ({
      name,
      offers,
      offers_pct: totalOffers > 0 ? round1((offers / totalOffers) * 100) : 0,
    }));

  const apps = loadApplications();
  const funnel: ApplicationFunnel = {
    total: apps.length,
    saved: 0,
    applied: 0,
    interview: 0,
    offer: 0,
    rejected: 0,
  };

  for (const app of apps) {
    funnel[app.status] += 1;
  }

  return {
    market: {
      total_offers: totalOffers,
      total_companies: totalCompanies,
      offers_with_salary: offersWithSalary,
      offers_with_salary_pct: totalOffers > 0 ? round1((offersWithSalary / totalOffers) * 100) : 0,
      avg_salary_pln: avgSalaryPln,
      by_source: bySource,
      top_technologies: topTechnologies,
    },
    applications: funnel,
  };
}
