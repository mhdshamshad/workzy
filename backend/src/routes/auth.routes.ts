import { Router } from "express";

import { ROLE } from "@/constants";
import { IAuthController } from "@/core/interfaces/controllers/IAuthController";
import { container } from "@/di/container";
import { TYPES } from "@/di/types";
import {
  ForgotPasswordRequestDTO,
  GoogleAuthRequestDTO,
  LoginRequestDTO,
  RegisterRequestDTO,
  ResendOtpRequestDTO,
  ResetPasswordRequestDTO,
  VerifyOtpRequestDTO,
} from "@/dtos/requests/auth.dto";
import { authenticate } from "@/middlewares/auth.middleware";
import {
  authLimiter,
  otpResendLimiter,
  otpVerifyLimiter,
} from "@/middlewares/rateLimit.middleware";
import { validateDto } from "@/middlewares/validate-dto.middleware";

const router = Router();

const authController = container.get<IAuthController>(TYPES.AuthController);

router.post("/register", authLimiter, validateDto(RegisterRequestDTO), authController.register);
router.post(
  "/verify-otp",
  otpVerifyLimiter,
  validateDto(VerifyOtpRequestDTO),
  authController.verifyOTP
);
router.post(
  "/resend-otp",
  otpResendLimiter,
  validateDto(ResendOtpRequestDTO),
  authController.resendOtp
);
router.post("/login", authLimiter, validateDto(LoginRequestDTO), authController.login);
router.post("/google", authLimiter, validateDto(GoogleAuthRequestDTO), authController.googleLogin);
router.post("/logout", authController.logout);
router.post(
  "/logout-all",
  authenticate([ROLE.USER, ROLE.WORKER, ROLE.ADMIN]),
  authController.logoutAll
);

router.post(
  "/forgot-password",
  otpResendLimiter,
  validateDto(ForgotPasswordRequestDTO),
  authController.forgotPassword
);
router.post(
  "/reset-password",
  authLimiter,
  validateDto(ResetPasswordRequestDTO),
  authController.resetPassword
);

router.post("/refresh-token", authController.refreshToken);
router.post("/switch-role", authenticate([ROLE.USER, ROLE.WORKER]), authController.switchRole);

export default router;
