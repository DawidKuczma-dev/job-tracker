from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Float, case, cast, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.application import APPLICATION_STATUSES, Application
from app.models.etl import JobOffer, Technology, offer_technologies
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    ApplicationFunnel,
    MarketOverview,
    SourceStats,
    TechnologyStats,
)

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


def _pct(part: int, whole: int) -> float:
    return round(part * 100.0 / whole, 1) if whole > 0 else 0.0


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    db: Annotated[Session, Depends(get_db)],
    top_tech_limit: Annotated[int, Query(ge=1, le=50)] = 10,
) -> AnalyticsOverviewResponse:
    # Midpoint when both positive bounds exist; ignore 0/NULL placeholders.
    effective_salary = case(
        (
            (JobOffer.salary_min_pln > 0) & (JobOffer.salary_max_pln > 0),
            (
                cast(JobOffer.salary_min_pln, Float)
                + cast(JobOffer.salary_max_pln, Float)
            )
            / 2.0,
        ),
        (JobOffer.salary_min_pln > 0, cast(JobOffer.salary_min_pln, Float)),
        (JobOffer.salary_max_pln > 0, cast(JobOffer.salary_max_pln, Float)),
    )

    total_offers, total_companies, offers_with_salary, overall_avg = db.execute(
        select(
            func.count(JobOffer.id),
            func.count(func.distinct(JobOffer.company_id)),
            func.count(effective_salary),
            func.avg(effective_salary),
        )
    ).one()

    total_offers = int(total_offers or 0)
    total_companies = int(total_companies or 0)
    offers_with_salary = int(offers_with_salary or 0)

    source_rows = db.execute(
        select(
            JobOffer.source,
            func.count(JobOffer.id).label("offers"),
            func.count(effective_salary).label("with_salary"),
            func.avg(effective_salary).label("avg_salary"),
        )
        .group_by(JobOffer.source)
        .order_by(func.count(JobOffer.id).desc(), JobOffer.source.asc())
    ).all()

    by_source = [
        SourceStats(
            source=row.source,
            offers=int(row.offers),
            with_salary=int(row.with_salary),
            with_salary_pct=_pct(int(row.with_salary), int(row.offers)),
            avg_salary_pln=(
                round(float(row.avg_salary), 2) if row.avg_salary is not None else None
            ),
        )
        for row in source_rows
    ]

    tech_count = func.count(offer_technologies.c.offer_id)
    tech_rows = db.execute(
        select(Technology.name, tech_count.label("offers"))
        .join(
            offer_technologies,
            offer_technologies.c.technology_id == Technology.id,
        )
        .group_by(Technology.id, Technology.name)
        .order_by(tech_count.desc(), Technology.name.asc())
        .limit(top_tech_limit)
    ).all()

    top_technologies = [
        TechnologyStats(
            name=row.name,
            offers=int(row.offers),
            offers_pct=_pct(int(row.offers), total_offers),
        )
        for row in tech_rows
    ]

    app_rows = db.execute(
        select(Application.status, func.count(Application.id)).group_by(
            Application.status
        )
    ).all()
    funnel_counts = {status_name: 0 for status_name in APPLICATION_STATUSES}
    for status_name, count in app_rows:
        if status_name in funnel_counts:
            funnel_counts[status_name] = int(count)

    return AnalyticsOverviewResponse(
        market=MarketOverview(
            total_offers=total_offers,
            total_companies=total_companies,
            offers_with_salary=offers_with_salary,
            offers_with_salary_pct=_pct(offers_with_salary, total_offers),
            avg_salary_pln=(
                round(float(overall_avg), 2) if overall_avg is not None else None
            ),
            by_source=by_source,
            top_technologies=top_technologies,
        ),
        applications=ApplicationFunnel(
            total=sum(funnel_counts.values()),
            **funnel_counts,
        ),
    )
