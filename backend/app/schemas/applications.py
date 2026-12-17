from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

ApplicationStatus = Literal["saved", "applied", "interview", "offer", "rejected"]


class ApplicationCreate(BaseModel):
    job_offer_id: int | None = Field(default=None, ge=1)
    company_name: str | None = Field(default=None, max_length=255)
    title: str | None = Field(default=None, max_length=255)
    source: str | None = Field(default=None, max_length=50)
    url: str | None = None
    status: ApplicationStatus = "saved"
    salary_min_pln: float | None = Field(default=None, ge=0)
    salary_max_pln: float | None = Field(default=None, ge=0)
    cv_version: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    applied_at: datetime | None = None

    @model_validator(mode="after")
    def require_fields_for_manual_entry(self) -> "ApplicationCreate":
        if self.job_offer_id is None:
            if not self.company_name or not self.company_name.strip():
                raise ValueError("company_name is required for manual applications")
            if not self.title or not self.title.strip():
                raise ValueError("title is required for manual applications")
        return self


class ApplicationUpdate(BaseModel):
    company_name: str | None = Field(default=None, max_length=255)
    title: str | None = Field(default=None, max_length=255)
    source: str | None = Field(default=None, max_length=50)
    url: str | None = None
    status: ApplicationStatus | None = None
    salary_min_pln: float | None = Field(default=None, ge=0)
    salary_max_pln: float | None = Field(default=None, ge=0)
    cv_version: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    applied_at: datetime | None = None


class ApplicationOut(BaseModel):
    id: int
    job_offer_id: int | None
    company_name: str
    title: str
    source: str
    url: str | None
    status: ApplicationStatus
    salary_min_pln: float | None
    salary_max_pln: float | None
    cv_version: str | None
    notes: str | None
    applied_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ApplicationListResponse(BaseModel):
    items: list[ApplicationOut]
    total: int
