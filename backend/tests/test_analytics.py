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
from app.models.application import Application
from app.models.etl import Company, EtlBase, JobOffer, Technology


def _make_client(seed: bool) -> Iterator[TestClient]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    EtlBase.metadata.create_all(engine)
    Base.metadata.create_all(engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    if seed:
        with testing_session() as db:
            _seed_data(db)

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


@pytest.fixture
def seeded_client() -> Iterator[TestClient]:
    yield from _make_client(seed=True)


@pytest.fixture
def empty_client() -> Iterator[TestClient]:
    yield from _make_client(seed=False)


def _seed_data(db: Session) -> None:
    acme = Company(name="Acme Labs")
    globex = Company(name="Globex")

    python = Technology(name="python")
    sql = Technology(name="sql")
    docker = Technology(name="docker")

    now = datetime(2026, 12, 16, 10, 0, tzinfo=UTC)
    db.add_all(
        [
            JobOffer(
                source="solidjobs",
                external_id="sj-1",
                company=acme,
                title="Mid Python Dev",
                experience_level="mid",
                salary_min_pln=Decimal("14000.00"),
                salary_max_pln=Decimal("18000.00"),
                published_at=now,
                technologies=[python, sql, docker],
            ),
            JobOffer(
                source="solidjobs",
                external_id="sj-2",
                company=acme,
                title="Junior Python Dev",
                experience_level="junior",
                salary_min_pln=Decimal("10000.00"),
                salary_max_pln=Decimal("0.00"),
                published_at=now,
                technologies=[python, sql],
            ),
            JobOffer(
                source="remotive",
                external_id="rm-1",
                company=globex,
                title="Python Intern",
                experience_level="intern",
                salary_min_pln=Decimal("0.00"),
                salary_max_pln=None,
                published_at=now,
                technologies=[python],
            ),
            JobOffer(
                source="jobicy",
                external_id="jb-1",
                company=globex,
                title="Backend Engineer",
                experience_level=None,
                salary_min_pln=None,
                salary_max_pln=Decimal("20000.00"),
                published_at=now,
                technologies=[],
            ),
            Application(company_name="Acme Labs", title="Role 1", status="saved"),
            Application(company_name="Acme Labs", title="Role 2", status="saved"),
            Application(company_name="Globex", title="Role 3", status="applied"),
            Application(company_name="Globex", title="Role 4", status="interview"),
        ]
    )
    db.commit()


def test_offer_filters_returns_sorted_values_and_cors_header(
    seeded_client: TestClient,
) -> None:
    response = seeded_client.get(
        "/api/v1/offers/filters",
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 200
    assert (
        response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    )
    assert response.json() == {
        "sources": ["jobicy", "remotive", "solidjobs"],
        "experience_levels": ["intern", "junior", "mid"],
        "technologies": ["python", "sql", "docker"],
    }


def test_analytics_overview_computes_market_and_funnel(
    seeded_client: TestClient,
) -> None:
    response = seeded_client.get("/api/v1/analytics/overview?top_tech_limit=2")
    assert response.status_code == 200
    data = response.json()

    assert data["market"] == {
        "total_offers": 4,
        "total_companies": 2,
        "offers_with_salary": 3,
        "offers_with_salary_pct": 75.0,
        "avg_salary_pln": 15333.33,
        "by_source": [
            {
                "source": "solidjobs",
                "offers": 2,
                "with_salary": 2,
                "with_salary_pct": 100.0,
                "avg_salary_pln": 13000.0,
            },
            {
                "source": "jobicy",
                "offers": 1,
                "with_salary": 1,
                "with_salary_pct": 100.0,
                "avg_salary_pln": 20000.0,
            },
            {
                "source": "remotive",
                "offers": 1,
                "with_salary": 0,
                "with_salary_pct": 0.0,
                "avg_salary_pln": None,
            },
        ],
        "top_technologies": [
            {"name": "python", "offers": 3, "offers_pct": 75.0},
            {"name": "sql", "offers": 2, "offers_pct": 50.0},
        ],
    }

    assert data["applications"] == {
        "total": 4,
        "saved": 2,
        "applied": 1,
        "interview": 1,
        "offer": 0,
        "rejected": 0,
    }


def test_analytics_overview_empty_database(empty_client: TestClient) -> None:
    response = empty_client.get("/api/v1/analytics/overview")
    assert response.status_code == 200
    assert response.json() == {
        "market": {
            "total_offers": 0,
            "total_companies": 0,
            "offers_with_salary": 0,
            "offers_with_salary_pct": 0.0,
            "avg_salary_pln": None,
            "by_source": [],
            "top_technologies": [],
        },
        "applications": {
            "total": 0,
            "saved": 0,
            "applied": 0,
            "interview": 0,
            "offer": 0,
            "rejected": 0,
        },
    }
