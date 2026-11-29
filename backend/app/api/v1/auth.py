from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.api.deps import get_current_admin, get_current_user, get_db
from app.api.v1.common import actor_object_id, client_ip
from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.mongo import Database
from app.schemas.auth import LoginRequest, TokenResponse, UserOut
from app.schemas.users import ChangePasswordRequest, UpdateSelfRequest
from app.services.audit import record_audit
from app.services.auth import authenticate
from app.services.login_throttle import (
    check_login_allowed,
    clear_login_failures,
    register_login_failure,
)
from app.services.users import get_user_by_id, normalize_email

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
async def login(
    payload: LoginRequest,
    db: Annotated[Database, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TokenResponse:
    email = normalize_email(str(payload.email))
    throttle = await check_login_allowed(db, email)
    if not throttle.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Try again later.",
            headers={"Retry-After": str(throttle.retry_after)},
        )

    user = await authenticate(db, payload.email, payload.password)
    if user is None:
        failure = await register_login_failure(db, email)
        if not failure.allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many login attempts. Try again later.",
                headers={"Retry-After": str(failure.retry_after)},
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    await clear_login_failures(db, email)
    token, expires_in = create_access_token(
        str(user["_id"]), user.get("token_version", 0), settings
    )
    return TokenResponse(access_token=token, expires_in=expires_in)


@router.get("/me", response_model=UserOut)
async def me(user: Annotated[UserOut, Depends(get_current_user)]) -> UserOut:
    return user


@router.patch("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    user: Annotated[UserOut, Depends(get_current_admin)],
    db: Annotated[Database, Depends(get_db)],
) -> Response:
    document = await get_user_by_id(db, user.id)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User is not active",
            headers={"WWW-Authenticate": "Bearer"},
        )

    valid = await run_in_threadpool(
        verify_password, payload.current_password, document["password_hash"]
    )
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid current password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    password_hash = await run_in_threadpool(hash_password, payload.new_password)
    updated = await db.users.find_one_and_update(
        {"_id": document["_id"], "token_version": document.get("token_version", 0)},
        {
            "$set": {"password_hash": password_hash, "updated_at": datetime.now(UTC)},
            "$inc": {"token_version": 1},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Password was changed in another session. Try again.",
        )

    await record_audit(
        db,
        actor_id=actor_object_id(user),
        action="user.password_change",
        target=user.email,
        after={"password_changed": True},
        ip=client_ip(request),
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/me", status_code=status.HTTP_204_NO_CONTENT)
async def update_me(
    payload: UpdateSelfRequest,
    request: Request,
    user: Annotated[UserOut, Depends(get_current_admin)],
    db: Annotated[Database, Depends(get_db)],
) -> Response:
    document = await get_user_by_id(db, user.id)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User is not active",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.new_password is not None:
        assert payload.current_password is not None
        valid = await run_in_threadpool(
            verify_password, payload.current_password, document["password_hash"]
        )
        if not valid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid current password",
                headers={"WWW-Authenticate": "Bearer"},
            )

    updates: dict[str, Any] = {}
    email_changed = False
    if payload.email is not None:
        email = normalize_email(str(payload.email))
        if email != document["email"]:
            updates["email"] = email
            email_changed = True
    if payload.new_password is not None:
        updates["password_hash"] = await run_in_threadpool(
            hash_password, payload.new_password
        )
    if not updates:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    updates["updated_at"] = datetime.now(UTC)

    try:
        updated = await db.users.find_one_and_update(
            {
                "_id": document["_id"],
                "token_version": document.get("token_version", 0),
            },
            {
                "$set": updates,
                "$inc": {"token_version": 1},
            },
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with that email already exists",
        ) from error
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account was updated in another session. Try again.",
        )

    before: dict[str, Any] = {}
    after: dict[str, Any] = {}
    if email_changed:
        before["email"] = document["email"]
        after["email"] = updated["email"]
    if payload.new_password is not None:
        after["password_changed"] = True

    await record_audit(
        db,
        actor_id=actor_object_id(user),
        action="user.self_update",
        target=updated["email"],
        before=before or None,
        after=after,
        ip=client_ip(request),
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
