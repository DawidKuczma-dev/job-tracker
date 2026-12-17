from datetime import datetime

from pydantic import BaseModel


class OfferOut(BaseModel):
    id: int
    source: str
    external_id: str
    company_name: str
    title: str
    experience_level: str | None
    location: str | None
    job_type: str | None
    salary_min: float | None
    salary_max: float | None
    salary_currency: str | None
    salary_min_pln: float | None
    salary_max_pln: float | None
    published_at: datetime | None
    url: str | None
    technologies: list[str]


class OfferListResponse(BaseModel):
    items: list[OfferOut]
    total: int
    limit: int
    offset: int


class OfferFiltersResponse(BaseModel):
    sources: list[str]
    experience_levels: list[str]
    technologies: list[str]
