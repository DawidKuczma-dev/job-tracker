export type SortOption = 'newest' | 'salary_desc' | 'salary_asc';
export type ApplicationStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'rejected';

export interface HealthResponse {
  status: string;
  database: string;
}

export interface OfferOut {
  id: number;
  source: string;
  external_id: string;
  company_name: string;
  title: string;
  experience_level: string | null;
  location: string | null;
  job_type: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_min_pln: number | null;
  salary_max_pln: number | null;
  published_at: string | null;
  url: string | null;
  technologies: string[];
}

export interface OfferListResponse {
  items: OfferOut[];
  total: number;
  limit: number;
  offset: number;
}

export interface OfferFiltersResponse {
  sources: string[];
  experience_levels: string[];
  technologies: string[];
}

export interface OfferQueryParams {
  q?: string;
  source?: string;
  experience_level?: string;
  location?: string;
  technology?: string;
  min_salary_pln?: number;
  sort?: SortOption;
  limit?: number;
  offset?: number;
}

export interface ApplicationOut {
  id: number;
  job_offer_id: number | null;
  company_name: string;
  title: string;
  source: string;
  url: string | null;
  status: ApplicationStatus;
  salary_min_pln: number | null;
  salary_max_pln: number | null;
  cv_version: string | null;
  notes: string | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationListResponse {
  items: ApplicationOut[];
  total: number;
}

export interface SourceStats {
  source: string;
  offers: number;
  with_salary: number;
  with_salary_pct: number;
  avg_salary_pln: number | null;
}

export interface TechnologyStats {
  name: string;
  offers: number;
  offers_pct: number;
}

export interface MarketOverview {
  total_offers: number;
  total_companies: number;
  offers_with_salary: number;
  offers_with_salary_pct: number;
  avg_salary_pln: number | null;
  by_source: SourceStats[];
  top_technologies: TechnologyStats[];
}

export interface ApplicationFunnel {
  total: number;
  saved: number;
  applied: number;
  interview: number;
  offer: number;
  rejected: number;
}

export interface AnalyticsOverviewResponse {
  market: MarketOverview;
  applications: ApplicationFunnel;
}

export interface ApplicationCreatePayload {
  company_name: string;
  title: string;
  source?: string;
  url?: string | null;
  status?: ApplicationStatus;
  salary_min_pln?: number | null;
  salary_max_pln?: number | null;
  cv_version?: string | null;
  notes?: string | null;
}

export interface ApplicationUpdatePayload {
  company_name?: string;
  title?: string;
  source?: string;
  url?: string | null;
  status?: ApplicationStatus;
  salary_min_pln?: number | null;
  salary_max_pln?: number | null;
  cv_version?: string | null;
  notes?: string | null;
}
