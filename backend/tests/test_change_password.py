from httpx import AsyncClient

from app.db.mongo import Database
from app.services.users import UserDocument
from tests.conftest import (
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
    OPERATOR_PASSWORD,
    login_headers,
)

NEW_PASSWORD = "a new long password"
PATH = "/api/v1/auth/me/password"


async def test_change_password_invalidates_all_sessions(
    api: AsyncClient, db: Database, admin: UserDocument
) -> None:
    session = await login_headers(api, ADMIN_EMAIL, ADMIN_PASSWORD)
    before = await db.users.find_one({"_id": admin["_id"]})
    assert before is not None

    response = await api.patch(
        PATH,
        headers=session,
        json={"current_password": ADMIN_PASSWORD, "new_password": NEW_PASSWORD},
    )

    assert response.status_code == 204
    updated = await db.users.find_one({"_id": admin["_id"]})
    assert updated is not None
    assert updated["password_hash"] != before["password_hash"]
    assert updated["token_version"] == before["token_version"] + 1

    me = await api.get("/api/v1/auth/me", headers=session)
    assert me.status_code == 401
    old_login = await api.post(
        "/api/v1/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
    )
    assert old_login.status_code == 401
    new_session = await login_headers(api, ADMIN_EMAIL, NEW_PASSWORD)
    assert new_session["Authorization"].startswith("Bearer ")

    audit = await db.audit_logs.find_one({"action": "user.password_change"})
    assert audit is not None
    assert audit["target"] == ADMIN_EMAIL
    assert audit["after"] == {"password_changed": True}
    assert NEW_PASSWORD not in str(audit)


async def test_change_password_rejects_wrong_current_password(
    api: AsyncClient,
    db: Database,
    admin: UserDocument,
    admin_headers: dict[str, str],
) -> None:
    before = await db.users.find_one({"_id": admin["_id"]})
    assert before is not None

    response = await api.patch(
        PATH,
        headers=admin_headers,
        json={"current_password": "not my password", "new_password": NEW_PASSWORD},
    )

    assert response.status_code == 401
    after = await db.users.find_one({"_id": admin["_id"]})
    assert after is not None
    assert after["password_hash"] == before["password_hash"]
    assert after["token_version"] == before["token_version"]
    assert await db.audit_logs.count_documents({"action": "user.password_change"}) == 0


async def test_change_password_rejects_short_password(
    api: AsyncClient, admin_headers: dict[str, str]
) -> None:
    response = await api.patch(
        PATH,
        headers=admin_headers,
        json={"current_password": ADMIN_PASSWORD, "new_password": "short"},
    )

    assert response.status_code == 422
    detail = response.json()["detail"]
    assert all("input" not in item and "ctx" not in item for item in detail)
    assert '"short"' not in response.text


async def test_operator_can_change_own_password(
    api: AsyncClient,
    db: Database,
    operator: UserDocument,
    operator_headers: dict[str, str],
) -> None:
    response = await api.patch(
        PATH,
        headers=operator_headers,
        json={"current_password": OPERATOR_PASSWORD, "new_password": NEW_PASSWORD},
    )

    assert response.status_code == 204
    updated = await db.users.find_one({"_id": operator["_id"]})
    assert updated is not None
    assert updated["token_version"] == operator["token_version"] + 1

    me = await api.get("/api/v1/auth/me", headers=operator_headers)
    assert me.status_code == 401
