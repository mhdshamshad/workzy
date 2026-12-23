import { IsNotEmpty, IsString } from "class-validator";

import { EmailField, NameRule, OtpField, PasswordRule } from "@/validations/rules";
import { Trim } from "@/validations/trim.decorator";

export class RegisterRequestDTO {
  @NameRule() name!: string;
  @EmailField() email!: string;
  @PasswordRule() password!: string;
}

export class LoginRequestDTO {
  @EmailField() email!: string;

  @IsString()
  @IsNotEmpty({ message: "Password is required" })
  password!: string;
}

export class VerifyOtpRequestDTO {
  @EmailField() email!: string;
  @OtpField() otp!: string;
}

export class ResendOtpRequestDTO {
  @EmailField() email!: string;
}

export class ForgotPasswordRequestDTO {
  @EmailField() email!: string;
}

export class ResetPasswordRequestDTO {
  @EmailField() email!: string;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: "Reset token is required" })
  token!: string;

  @PasswordRule() password!: string;
}
