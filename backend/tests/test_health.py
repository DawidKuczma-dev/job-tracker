from collections.abc import Iterator

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.core.database import get_db
from app.main import app


class _DummySession:
    def execute(self, _stmt: object) -> None:
        pass


def test_health_ok() -> None:
    def override_get_db() -> Iterator[_DummySession]:
        yield _DummySession()

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


class _FailingSession:
    def execute(self, _stmt: object) -> None:
        raise SQLAlchemyError("connection failed")


def test_health_db_unavailable() -> None:
    def override_get_db() -> Iterator[_FailingSession]:
        yield _FailingSession()

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
    assert response.json() == {"detail": "database unavailable"}
