import { Router } from "express";
import passport from "passport";

import logger from "@/config/logger";
import { CLIENT_URL, ROLE } from "@/constants";
import { IAuthController } from "@/core/interfaces/controllers/IAuthController";
import { container } from "@/di/container";
import { TYPES } from "@/di/types";
import {
  ForgotPasswordRequestDTO,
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

import type { Profile } from "passport-google-oauth20";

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

router.get(
  "/google",
  passport.authenticate("google", {
    session: false,
    scope: ["email", "profile"],
  })
);

router.get(
  "/google/callback",
  (req, res, next) => {
    passport.authenticate(
      "google",
      { session: false },
      (error: Error | null, user: Profile | false | undefined) => {
        if (error || !user) {
          if (error) {
            logger.error("Google OAuth callback failed:", error);
          }
          res.redirect(`${CLIENT_URL}/auth/google/callback?error=google_auth_failed`);
          return;
        }

        req.googleProfile = user;
        next();
      }
    )(req, res, next);
  },
  authController.handleGoogleUser
);

export default router;
