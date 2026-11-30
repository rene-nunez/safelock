from typing import Self

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.schemas.auth import PASSWORD_MAX_LENGTH, Role

PASSWORD_MIN_LENGTH = 12


class CreateUserRequest(BaseModel):
    email: EmailStr
    password: str = Field(
        min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH
    )
    role: Role = "operator"


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(
        min_length=1, max_length=PASSWORD_MAX_LENGTH
    )
    new_password: str = Field(
        min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH
    )


class UpdateSelfRequest(BaseModel):
    email: EmailStr | None = None
    current_password: str | None = Field(
        default=None, min_length=1, max_length=PASSWORD_MAX_LENGTH
    )
    new_password: str | None = Field(
        default=None, min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH
    )

    @field_validator("email", mode="before")
    @classmethod
    def blank_email_is_omitted(cls, value: object) -> object:
        if isinstance(value, str) and value.strip() == "":
            return None
        return value

    @model_validator(mode="after")
    def require_a_change(self) -> Self:
        if self.email is None and self.new_password is None:
            raise ValueError("At least one field must be provided")
        if (self.current_password is None) != (self.new_password is None):
            raise ValueError("current_password is required with new_password")
        return self


class UpdateUserRequest(BaseModel):
    role: Role | None = None
    email: EmailStr | None = None
    active: bool | None = None
    password: str | None = Field(
        default=None,
        min_length=PASSWORD_MIN_LENGTH,
        max_length=PASSWORD_MAX_LENGTH,
    )

    @field_validator("email", mode="before")
    @classmethod
    def blank_email_is_omitted(cls, value: object) -> object:
        if isinstance(value, str) and value.strip() == "":
            return None
        return value

    @model_validator(mode="after")
    def require_a_change(self) -> Self:
        if (
            self.role is None
            and self.email is None
            and self.active is None
            and self.password is None
        ):
            raise ValueError("At least one field must be provided")
        return self
