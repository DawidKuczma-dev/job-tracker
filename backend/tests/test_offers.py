from collections.abc import Iterator
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.main import app
from app.models.etl import Company, EtlBase, JobOffer, Technology


@pytest.fixture
def client() -> Iterator[TestClient]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    EtlBase.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    with testing_session() as session:
        _seed_offers(session)

    def override_get_db() -> Iterator[Session]:
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def _seed_offers(db: Session) -> None:
    acme = Company(name="Acme Labs")
    globex = Company(name="Globex")

    python = Technology(name="python")
    sql = Technology(name="sql")
    docker = Technology(name="docker")

    offers = [
        JobOffer(
            source="solidjobs",
            external_id="sj-1",
            company=acme,
            title="Mid Python Developer",
            experience_level="mid",
            location="Krakow",
            job_type="hybrid",
            salary_min=Decimal("14000.00"),
            salary_max=Decimal("18000.00"),
            salary_currency="PLN",
            salary_min_pln=Decimal("14000.00"),
            salary_max_pln=Decimal("18000.00"),
            published_at=datetime(2026, 12, 15, 10, 0, tzinfo=UTC),
            url="https://example.com/sj-1",
            technologies=[python, sql, docker],
        ),
        JobOffer(
            source="justjoinit",
            external_id="jj-1",
            company=globex,
            title="Junior Python Engineer",
            experience_level="junior",
            location="Krakow",
            job_type="office",
            salary_min=Decimal("8000.00"),
            salary_max=Decimal("10000.00"),
            salary_currency="PLN",
            salary_min_pln=Decimal("8000.00"),
            salary_max_pln=Decimal("10000.00"),
            published_at=datetime(2026, 12, 16, 12, 0, tzinfo=UTC),
            url="https://example.com/jj-1",
            technologies=[python, sql],
        ),
        JobOffer(
            source="remotive",
            external_id="rm-1",
            company=globex,
            title="Backend Engineer",
            experience_level="mid",
            location="Remote",
            job_type="remote",
            salary_min=Decimal("0.00"),
            salary_max=None,
            salary_currency="USD",
            salary_min_pln=Decimal("0.00"),
            salary_max_pln=None,
            published_at=datetime(2026, 12, 14, 9, 0, tzinfo=UTC),
            url="https://example.com/rm-1",
            technologies=[docker],
        ),
        JobOffer(
            source="jobicy",
            external_id="jb-1",
            company=acme,
            title="Senior Staff Developer",
            experience_level="senior",
            location="USA",
            job_type="remote",
            salary_min=Decimal("120000.00"),
            salary_max=Decimal("150000.00"),
            salary_currency="USD",
            salary_min_pln=Decimal("40000.00"),
            salary_max_pln=Decimal("50000.00"),
            published_at=datetime(2026, 12, 10, 8, 0, tzinfo=UTC),
            url="https://example.com/jb-1",
            technologies=[],
        ),
    ]
    db.add_all(offers)
    db.commit()


def test_list_offers_default_order_and_pagination(client: TestClient) -> None:
    response = client.get("/api/v1/offers?limit=2&offset=0")
    assert response.status_code == 200

    data = response.json()
    assert data["total"] == 4
    assert data["limit"] == 2
    assert data["offset"] == 0
    assert [item["external_id"] for item in data["items"]] == ["jj-1", "sj-1"]
    assert data["items"][1]["technologies"] == ["docker", "python", "sql"]


def test_filter_by_query_level_and_technology(client: TestClient) -> None:
    response = client.get(
        "/api/v1/offers?q=acme&experience_level=mid&technology=Python"
    )
    assert response.status_code == 200

    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["external_id"] == "sj-1"
    assert data["items"][0]["company_name"] == "Acme Labs"


def test_filter_by_source_location_and_min_salary(client: TestClient) -> None:
    response = client.get("/api/v1/offers?location=krakow&min_salary_pln=12000")
    assert response.status_code == 200
    assert [item["external_id"] for item in response.json()["items"]] == ["sj-1"]

    by_source = client.get("/api/v1/offers?source=Remotive")
    assert by_source.status_code == 200
    assert [item["external_id"] for item in by_source.json()["items"]] == ["rm-1"]

    no_zero = client.get("/api/v1/offers?min_salary_pln=0").json()
    assert "rm-1" not in [item["external_id"] for item in no_zero["items"]]


def test_sort_by_salary_puts_zero_and_missing_last(client: TestClient) -> None:
    desc = client.get("/api/v1/offers?sort=salary_desc").json()["items"]
    assert [item["external_id"] for item in desc] == ["jb-1", "sj-1", "jj-1", "rm-1"]

    asc = client.get("/api/v1/offers?sort=salary_asc").json()["items"]
    assert [item["external_id"] for item in asc] == ["jj-1", "sj-1", "jb-1", "rm-1"]


def test_get_offer_detail_and_404(client: TestClient) -> None:
    listing = client.get("/api/v1/offers?source=justjoinit").json()
    offer_id = listing["items"][0]["id"]

    detail = client.get(f"/api/v1/offers/{offer_id}")
    assert detail.status_code == 200
    assert detail.json()["title"] == "Junior Python Engineer"

    missing = client.get("/api/v1/offers/99999")
    assert missing.status_code == 404
    assert missing.json() == {"detail": "offer not found"}


def test_min_salary_filter_ignores_zero_upper_bound() -> None:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    EtlBase.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    with testing_session() as db:
        company = Company(name="ZeroMax Corp")
        db.add(
            JobOffer(
                source="solidjobs",
                external_id="sj-zero-max",
                company=company,
                title="Data Engineer",
                salary_min=Decimal("10000.00"),
                salary_max=Decimal("0.00"),
                salary_currency="PLN",
                salary_min_pln=Decimal("10000.00"),
                salary_max_pln=Decimal("0.00"),
            )
        )
        db.commit()

    def override_get_db() -> Iterator[Session]:
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        response = TestClient(app).get("/api/v1/offers?min_salary_pln=8000")
    finally:
        app.dependency_overrides.clear()
        engine.dispose()

    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["external_id"] == "sj-zero-max"
