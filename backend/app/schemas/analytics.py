from pydantic import BaseModel


class SourceStats(BaseModel):
    source: str
    offers: int
    with_salary: int
    with_salary_pct: float
    avg_salary_pln: float | None


class TechnologyStats(BaseModel):
    name: str
    offers: int
    offers_pct: float


class MarketOverview(BaseModel):
    total_offers: int
    total_companies: int
    offers_with_salary: int
    offers_with_salary_pct: float
    avg_salary_pln: float | None
    by_source: list[SourceStats]
    top_technologies: list[TechnologyStats]


class ApplicationFunnel(BaseModel):
    total: int
    saved: int
    applied: int
    interview: int
    offer: int
    rejected: int


class AnalyticsOverviewResponse(BaseModel):
    market: MarketOverview
    applications: ApplicationFunnel
