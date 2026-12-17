from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.models.application import Application
from app.models.etl import JobOffer
from app.schemas.applications import (
    ApplicationCreate,
    ApplicationListResponse,
    ApplicationOut,
    ApplicationStatus,
    ApplicationUpdate,
)

router = APIRouter(prefix="/api/v1/applications", tags=["applications"])

REQUIRED_STRING_FIELDS = ("company_name", "title", "source", "status")


def _to_decimal(value: float | None) -> Decimal | None:
    return Decimal(str(value)) if value is not None else None


def _clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def _positive_decimal(value: Decimal | None) -> Decimal | None:
    if value is not None and value > 0:
        return value
    return None


def _to_application_out(row: Application) -> ApplicationOut:
    return ApplicationOut(
        id=row.id,
        job_offer_id=row.job_offer_id,
        company_name=row.company_name,
        title=row.title,
        source=row.source,
        url=row.url,
        status=row.status,
        salary_min_pln=(
            float(row.salary_min_pln) if row.salary_min_pln is not None else None
        ),
        salary_max_pln=(
            float(row.salary_max_pln) if row.salary_max_pln is not None else None
        ),
        cv_version=row.cv_version,
        notes=row.notes,
        applied_at=row.applied_at,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.get("", response_model=ApplicationListResponse)
def list_applications(
    db: Annotated[Session, Depends(get_db)],
    status_filter: Annotated[ApplicationStatus | None, Query(alias="status")] = None,
    q: str | None = None,
) -> ApplicationListResponse:
    conditions = []

    if status_filter is not None:
        conditions.append(Application.status == status_filter)

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        conditions.append(
            or_(
                Application.title.ilike(pattern),
                Application.company_name.ilike(pattern),
            )
        )

    stmt = (
        select(Application)
        .where(*conditions)
        .order_by(Application.updated_at.desc(), Application.id.desc())
    )
    rows = db.scalars(stmt).all()

    return ApplicationListResponse(
        items=[_to_application_out(row) for row in rows],
        total=len(rows),
    )


@router.post("", response_model=ApplicationOut, status_code=status.HTTP_201_CREATED)
def create_application(
    payload: ApplicationCreate,
    db: Annotated[Session, Depends(get_db)],
) -> ApplicationOut:
    company_name = _clean_text(payload.company_name)
    title = _clean_text(payload.title)
    source = _clean_text(payload.source)
    url = _clean_text(payload.url)
    salary_min = _to_decimal(payload.salary_min_pln)
    salary_max = _to_decimal(payload.salary_max_pln)

    if payload.job_offer_id is not None:
        existing = db.scalar(
            select(Application.id).where(
                Application.job_offer_id == payload.job_offer_id
            )
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="offer is already tracked",
            )

        offer = db.scalar(
            select(JobOffer)
            .options(joinedload(JobOffer.company))
            .where(JobOffer.id == payload.job_offer_id)
        )
        if offer is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="offer not found",
            )

        company_name = company_name or offer.company.name
        title = title or offer.title
        source = source or offer.source
        url = url or offer.url
        if salary_min is None:
            salary_min = _positive_decimal(offer.salary_min_pln)
        if salary_max is None:
            salary_max = _positive_decimal(offer.salary_max_pln)
    else:
        source = source or "manual"

    applied_at = payload.applied_at
    if applied_at is None and payload.status == "applied":
        applied_at = datetime.now(UTC)

    row = Application(
        job_offer_id=payload.job_offer_id,
        company_name=company_name,
        title=title,
        source=source,
        url=url,
        status=payload.status,
        salary_min_pln=salary_min,
        salary_max_pln=salary_max,
        cv_version=_clean_text(payload.cv_version),
        notes=_clean_text(payload.notes),
        applied_at=applied_at,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="offer is already tracked",
        ) from exc

    db.refresh(row)
    return _to_application_out(row)


@router.get("/{application_id}", response_model=ApplicationOut)
def get_application(
    application_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> ApplicationOut:
    row = db.get(Application, application_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="application not found",
        )
    return _to_application_out(row)


@router.patch("/{application_id}", response_model=ApplicationOut)
def update_application(
    application_id: int,
    payload: ApplicationUpdate,
    db: Annotated[Session, Depends(get_db)],
) -> ApplicationOut:
    row = db.get(Application, application_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="application not found",
        )

    updates = payload.model_dump(exclude_unset=True)

    for field in REQUIRED_STRING_FIELDS:
        if field in updates:
            cleaned = _clean_text(updates[field])
            if cleaned is None:
                raise HTTPException(
                    status_code=422,
                    detail=f"{field} cannot be empty",
                )
            updates[field] = cleaned

    for field in ("url", "cv_version", "notes"):
        if field in updates:
            updates[field] = _clean_text(updates[field])

    for field in ("salary_min_pln", "salary_max_pln"):
        if field in updates:
            updates[field] = _to_decimal(updates[field])

    for field, value in updates.items():
        setattr(row, field, value)

    if (
        updates.get("status") == "applied"
        and "applied_at" not in updates
        and row.applied_at is None
    ):
        row.applied_at = datetime.now(UTC)

    db.commit()
    db.refresh(row)
    return _to_application_out(row)


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(
    application_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    row = db.get(Application, application_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="application not found",
        )

    db.delete(row)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
