from httpx import AsyncClient

from app.db.mongo import Database
from app.services.users import UserDocument
from tests.conftest import (
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
    OPERATOR_EMAIL,
    login_headers,
)

NEW_EMAIL = "new.admin@example.com"
NEW_PASSWORD = "a new long password"
PATH = "/api/v1/auth/me"


async def test_update_self_changes_email_and_password_together(
    api: AsyncClient,
    db: Database,
    admin: UserDocument,
) -> None:
    session = await login_headers(api, ADMIN_EMAIL, ADMIN_PASSWORD)
    before = await db.users.find_one({"_id": admin["_id"]})
    assert before is not None

    response = await api.patch(
        PATH,
        headers=session,
        json={
            "email": "NEW.Admin@Example.COM",
            "current_password": ADMIN_PASSWORD,
            "new_password": NEW_PASSWORD,
        },
    )

    assert response.status_code == 204
    updated = await db.users.find_one({"_id": admin["_id"]})
    assert updated is not None
    assert updated["email"] == NEW_EMAIL
    assert updated["password_hash"] != before["password_hash"]
    assert updated["token_version"] == before["token_version"] + 1

    old_me = await api.get(PATH, headers=session)
    new_session = await login_headers(api, NEW_EMAIL, NEW_PASSWORD)
    assert old_me.status_code == 401
    assert new_session["Authorization"].startswith("Bearer ")

    audit = await db.audit_logs.find_one({"action": "user.self_update"})
    assert audit is not None
    assert audit["target"] == NEW_EMAIL
    assert audit["before"] == {"email": ADMIN_EMAIL}
    assert audit["after"] == {"email": NEW_EMAIL, "password_changed": True}
    assert NEW_PASSWORD not in str(audit)


async def test_update_self_rejects_wrong_current_password(
    api: AsyncClient,
    db: Database,
    admin: UserDocument,
    admin_headers: dict[str, str],
) -> None:
    response = await api.patch(
        PATH,
        headers=admin_headers,
        json={
            "email": NEW_EMAIL,
            "current_password": "not my password",
            "new_password": NEW_PASSWORD,
        },
    )

    assert response.status_code == 401
    stored = await db.users.find_one({"_id": admin["_id"]})
    assert stored is not None
    assert stored["email"] == ADMIN_EMAIL
    assert stored["password_hash"] == admin["password_hash"]
    assert stored["token_version"] == admin["token_version"]


async def test_update_self_changes_email_only(
    api: AsyncClient,
    db: Database,
    admin: UserDocument,
) -> None:
    session = await login_headers(api, ADMIN_EMAIL, ADMIN_PASSWORD)

    response = await api.patch(
        PATH, headers=session, json={"email": NEW_EMAIL}
    )

    assert response.status_code == 204
    stored = await db.users.find_one({"_id": admin["_id"]})
    assert stored is not None
    assert stored["email"] == NEW_EMAIL
    assert stored["token_version"] == admin["token_version"] + 1

    old_me = await api.get(PATH, headers=session)
    new_session = await login_headers(api, NEW_EMAIL, ADMIN_PASSWORD)
    assert old_me.status_code == 401
    assert new_session["Authorization"].startswith("Bearer ")


async def test_update_self_rejects_duplicate_email(
    api: AsyncClient,
    db: Database,
    admin: UserDocument,
    operator: UserDocument,
    admin_headers: dict[str, str],
) -> None:
    response = await api.patch(
        PATH, headers=admin_headers, json={"email": OPERATOR_EMAIL}
    )

    assert response.status_code == 409
    stored = await db.users.find_one({"_id": admin["_id"]})
    assert stored is not None
    assert stored["email"] == ADMIN_EMAIL
    assert stored["token_version"] == admin["token_version"]


async def test_update_self_ignores_blank_email(
    api: AsyncClient,
    db: Database,
    admin: UserDocument,
    admin_headers: dict[str, str],
) -> None:
    response = await api.patch(
        PATH,
        headers=admin_headers,
        json={
            "email": "",
            "current_password": ADMIN_PASSWORD,
            "new_password": NEW_PASSWORD,
        },
    )

    assert response.status_code == 204
    stored = await db.users.find_one({"_id": admin["_id"]})
    assert stored is not None
    assert stored["email"] == ADMIN_EMAIL
    new_session = await login_headers(api, ADMIN_EMAIL, NEW_PASSWORD)
    assert new_session["Authorization"].startswith("Bearer ")


async def test_update_self_requires_current_password_with_new_password(
    api: AsyncClient, admin_headers: dict[str, str]
) -> None:
    response = await api.patch(
        PATH, headers=admin_headers, json={"new_password": NEW_PASSWORD}
    )

    assert response.status_code == 422


async def test_update_self_rejects_empty_payload(
    api: AsyncClient, admin_headers: dict[str, str]
) -> None:
    response = await api.patch(PATH, headers=admin_headers, json={})

    assert response.status_code == 422
