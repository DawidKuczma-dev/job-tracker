from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.database import get_db
from app.models.etl import Company, JobOffer, Technology, offer_technologies
from app.schemas.offers import OfferFiltersResponse, OfferListResponse, OfferOut

router = APIRouter(prefix="/api/v1/offers", tags=["offers"])

SortOption = Literal["newest", "salary_desc", "salary_asc"]
LEVEL_ORDER = {"intern": 0, "junior": 1, "mid": 2, "senior": 3}


def _to_offer_out(offer: JobOffer) -> OfferOut:
    return OfferOut(
        id=offer.id,
        source=offer.source,
        external_id=offer.external_id,
        company_name=offer.company.name,
        title=offer.title,
        experience_level=offer.experience_level,
        location=offer.location,
        job_type=offer.job_type,
        salary_min=float(offer.salary_min) if offer.salary_min is not None else None,
        salary_max=float(offer.salary_max) if offer.salary_max is not None else None,
        salary_currency=offer.salary_currency,
        salary_min_pln=(
            float(offer.salary_min_pln) if offer.salary_min_pln is not None else None
        ),
        salary_max_pln=(
            float(offer.salary_max_pln) if offer.salary_max_pln is not None else None
        ),
        published_at=offer.published_at,
        url=offer.url,
        technologies=sorted(tech.name for tech in offer.technologies),
    )


@router.get("", response_model=OfferListResponse)
def list_offers(
    db: Annotated[Session, Depends(get_db)],
    q: str | None = None,
    source: str | None = None,
    experience_level: str | None = None,
    location: str | None = None,
    technology: str | None = None,
    min_salary_pln: Annotated[float | None, Query(ge=0)] = None,
    sort: SortOption = "newest",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> OfferListResponse:
    conditions = []

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        conditions.append(
            or_(
                JobOffer.title.ilike(pattern),
                JobOffer.company.has(Company.name.ilike(pattern)),
            )
        )

    if source and source.strip():
        conditions.append(func.lower(JobOffer.source) == source.strip().lower())

    if experience_level and experience_level.strip():
        conditions.append(
            func.lower(JobOffer.experience_level) == experience_level.strip().lower()
        )

    if location and location.strip():
        conditions.append(JobOffer.location.ilike(f"%{location.strip()}%"))

    if technology and technology.strip():
        conditions.append(
            JobOffer.technologies.any(
                func.lower(Technology.name) == technology.strip().lower()
            )
        )

    if min_salary_pln is not None:
        # Ignore 0 placeholders to stay consistent with salary sorting.
        effective_salary = func.coalesce(
            func.nullif(JobOffer.salary_max_pln, 0),
            func.nullif(JobOffer.salary_min_pln, 0),
        )
        conditions.append(effective_salary >= min_salary_pln)

    total_stmt = select(func.count(JobOffer.id)).where(*conditions)
    total = db.scalar(total_stmt) or 0

    stmt = (
        select(JobOffer)
        .options(joinedload(JobOffer.company), selectinload(JobOffer.technologies))
        .where(*conditions)
    )

    if sort == "salary_desc":
        stmt = stmt.order_by(
            func.nullif(JobOffer.salary_max_pln, 0).desc().nulls_last(),
            func.nullif(JobOffer.salary_min_pln, 0).desc().nulls_last(),
            JobOffer.id.desc(),
        )
    elif sort == "salary_asc":
        stmt = stmt.order_by(
            func.nullif(JobOffer.salary_min_pln, 0).asc().nulls_last(),
            func.nullif(JobOffer.salary_max_pln, 0).asc().nulls_last(),
            JobOffer.id.desc(),
        )
    else:
        stmt = stmt.order_by(
            JobOffer.published_at.desc().nulls_last(),
            JobOffer.id.desc(),
        )

    offers = db.scalars(stmt.limit(limit).offset(offset)).all()

    return OfferListResponse(
        items=[_to_offer_out(offer) for offer in offers],
        total=total,
        limit=limit,
        offset=offset,
    )


# Defined before /{offer_id} so "filters" is not parsed as an integer ID.
@router.get("/filters", response_model=OfferFiltersResponse)
def get_offer_filters(
    db: Annotated[Session, Depends(get_db)],
    tech_limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> OfferFiltersResponse:
    raw_sources = db.scalars(
        select(JobOffer.source).distinct().order_by(JobOffer.source.asc())
    ).all()
    raw_levels = db.scalars(
        select(JobOffer.experience_level)
        .where(JobOffer.experience_level.is_not(None))
        .distinct()
    ).all()
    tech_count = func.count(offer_technologies.c.offer_id)
    raw_techs = db.scalars(
        select(Technology.name)
        .join(
            offer_technologies,
            offer_technologies.c.technology_id == Technology.id,
        )
        .group_by(Technology.id, Technology.name)
        .order_by(tech_count.desc(), Technology.name.asc())
        .limit(tech_limit)
    ).all()

    experience_levels = sorted(
        (lvl for lvl in raw_levels if lvl),
        key=lambda lvl: (LEVEL_ORDER.get(lvl.lower(), 99), lvl.lower()),
    )
    return OfferFiltersResponse(
        sources=[s for s in raw_sources if s],
        experience_levels=experience_levels,
        technologies=list(raw_techs),
    )


@router.get("/{offer_id}", response_model=OfferOut)
def get_offer(
    offer_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> OfferOut:
    stmt = (
        select(JobOffer)
        .options(joinedload(JobOffer.company), selectinload(JobOffer.technologies))
        .where(JobOffer.id == offer_id)
    )
    offer = db.scalar(stmt)
    if offer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="offer not found",
        )
    return _to_offer_out(offer)
