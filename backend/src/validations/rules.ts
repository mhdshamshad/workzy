import { IsEmail, IsNotEmpty, IsString, Matches } from "class-validator";

import { PASSWORD_REGEX, NAME_REGEX, PHONE_REGEX } from "@/constants/validation";

import { Trim, TrimLowerCase } from "./trim.decorator";

function composeDecorators(...decorators: PropertyDecorator[]): PropertyDecorator {
  return (target, propertyKey) => {
    for (const decorator of decorators) {
      decorator(target, propertyKey);
    }
  };
}

export const PasswordRule = (): PropertyDecorator =>
  composeDecorators(
    IsString(),
    IsNotEmpty({ message: "Password is required" }),
    Matches(PASSWORD_REGEX, {
      message:
        "Password must contain uppercase, lowercase, number, special char & min 8 characters",
    })
  );

export const NameRule = (): PropertyDecorator =>
  composeDecorators(
    Trim(),
    IsString(),
    IsNotEmpty({ message: "Name is required" }),
    Matches(NAME_REGEX, {
      message: "Name must be 3-30 characters and contain only letters separated by single spaces",
    })
  );

export const PhoneRule = () =>
  Matches(PHONE_REGEX, {
    message: "Phone number must be exactly 10 digits",
  });

export const OtpRule = () =>
  Matches(/^\d{6}$/, {
    message: "OTP must be 6 digits",
  });

export const EmailField = (): PropertyDecorator =>
  composeDecorators(
    TrimLowerCase(),
    IsEmail({}, { message: "A valid email is required" }),
    IsNotEmpty({ message: "Email is required" })
  );

export const OtpField = (): PropertyDecorator => composeDecorators(Trim(), IsString(), OtpRule());

export const PhoneField = (): PropertyDecorator =>
  composeDecorators(
    Trim(),
    IsString(),
    IsNotEmpty({ message: "Phone number is required" }),
    PhoneRule()
  );
