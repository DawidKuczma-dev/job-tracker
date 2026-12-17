from collections.abc import Iterator
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models.etl import Company, EtlBase, JobOffer


@pytest.fixture
def client() -> Iterator[tuple[TestClient, int]]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    EtlBase.metadata.create_all(engine)
    Base.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    with testing_session() as db:
        company = Company(name="Acme Corp")
        offer = JobOffer(
            source="solidjobs",
            external_id="sj-100",
            company=company,
            title="Junior Backend Developer",
            location="Krakow",
            salary_min=Decimal("10000.00"),
            salary_max=Decimal("0.00"),
            salary_currency="PLN",
            salary_min_pln=Decimal("10000.00"),
            salary_max_pln=Decimal("0.00"),
            published_at=datetime(2026, 12, 16, 10, 0, tzinfo=UTC),
            url="https://example.com/sj-100",
        )
        db.add(offer)
        db.commit()
        offer_id = offer.id

    def override_get_db() -> Iterator[Session]:
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app), offer_id
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_create_application_from_etl_offer_and_block_duplicate(
    client: tuple[TestClient, int],
) -> None:
    test_client, offer_id = client

    created = test_client.post(
        "/api/v1/applications",
        json={"job_offer_id": offer_id},
    )
    assert created.status_code == 201
    data = created.json()
    assert data["company_name"] == "Acme Corp"
    assert data["title"] == "Junior Backend Developer"
    assert data["source"] == "solidjobs"
    assert data["status"] == "saved"
    assert data["salary_min_pln"] == 10000.0
    assert data["salary_max_pln"] is None
    assert data["applied_at"] is None

    duplicate = test_client.post(
        "/api/v1/applications",
        json={"job_offer_id": offer_id},
    )
    assert duplicate.status_code == 409

    missing = test_client.post(
        "/api/v1/applications",
        json={"job_offer_id": 99999},
    )
    assert missing.status_code == 404


def test_create_manual_application_and_validation(
    client: tuple[TestClient, int],
) -> None:
    test_client, _ = client

    invalid = test_client.post("/api/v1/applications", json={"title": "Python Dev"})
    assert invalid.status_code == 422

    manual = test_client.post(
        "/api/v1/applications",
        json={
            "company_name": "NFJ Company",
            "title": "Python Intern",
            "source": "nofluffjobs",
            "url": "https://nofluffjobs.com/example",
            "status": "applied",
            "cv_version": "CV_Python_v1.pdf",
        },
    )
    assert manual.status_code == 201
    data = manual.json()
    assert data["job_offer_id"] is None
    assert data["source"] == "nofluffjobs"
    assert data["status"] == "applied"
    assert data["applied_at"] is not None


def test_list_filter_update_and_delete_application(
    client: tuple[TestClient, int],
) -> None:
    test_client, offer_id = client

    app_one = test_client.post(
        "/api/v1/applications",
        json={"job_offer_id": offer_id},
    ).json()
    test_client.post(
        "/api/v1/applications",
        json={
            "company_name": "Pracuj Corp",
            "title": "SQL Analyst",
            "source": "pracuj",
            "status": "interview",
        },
    )

    by_status = test_client.get("/api/v1/applications?status=interview").json()
    assert by_status["total"] == 1
    assert by_status["items"][0]["company_name"] == "Pracuj Corp"

    by_query = test_client.get("/api/v1/applications?q=backend").json()
    assert by_query["total"] == 1
    assert by_query["items"][0]["id"] == app_one["id"]

    updated = test_client.patch(
        f"/api/v1/applications/{app_one['id']}",
        json={"status": "applied", "notes": "Sent tailored CV"},
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "applied"
    assert updated.json()["notes"] == "Sent tailored CV"
    assert updated.json()["applied_at"] is not None

    bad_patch = test_client.patch(
        f"/api/v1/applications/{app_one['id']}",
        json={"company_name": "   "},
    )
    assert bad_patch.status_code == 422

    deleted = test_client.delete(f"/api/v1/applications/{app_one['id']}")
    assert deleted.status_code == 204

    after_delete = test_client.get(f"/api/v1/applications/{app_one['id']}")
    assert after_delete.status_code == 404
