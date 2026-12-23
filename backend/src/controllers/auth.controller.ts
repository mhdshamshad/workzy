import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { inject, injectable } from "inversify";

import logger from "@/config/logger";
import { AUTH, CLIENT_URL, HTTPSTATUS, USER } from "@/constants";
import { IAuthController } from "@/core/interfaces/controllers/IAuthController";
import { IAuthService } from "@/core/interfaces/services/IAuthService";
import { TYPES } from "@/di/types";
import {
  ForgotPasswordRequestDTO,
  LoginRequestDTO,
  RegisterRequestDTO,
  ResendOtpRequestDTO,
  ResetPasswordRequestDTO,
  VerifyOtpRequestDTO,
} from "@/dtos/requests/auth.dto";
import { ApiResponse } from "@/utils/apiResponse";
import {
  clearRefreshTokenCookie,
  COOKIE_NAMES,
  setRefreshTokenCookie,
} from "@/utils/auth/cookieUtils";
import { requireAuthUser } from "@/utils/auth/request-auth.util";
import CustomError from "@/utils/customError";

@injectable()
export class AuthController implements IAuthController {
  constructor(@inject(TYPES.AuthService) private _authService: IAuthService) {}

  register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    await this._authService.requestRegisterOtp(req.body as RegisterRequestDTO);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.OTP_SENT));
  });

  verifyOTP = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { user, accessToken, refreshToken } = await this._authService.verifyRegistrationOtp(
      req.body as VerifyOtpRequestDTO
    );
    setRefreshTokenCookie(res, refreshToken);
    res.status(HTTPSTATUS.CREATED).json(new ApiResponse({ user, accessToken }, AUTH.LOGIN_SUCCESS));
  });

  resendOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    await this._authService.resendRegisterOtp((req.body as ResendOtpRequestDTO).email);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.OTP_RESENT));
  });

  login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { user, accessToken, refreshToken } = await this._authService.login(
      req.body as LoginRequestDTO
    );
    setRefreshTokenCookie(res, refreshToken);
    res.status(HTTPSTATUS.OK).json(new ApiResponse({ accessToken, user }, AUTH.LOGIN_SUCCESS));
  });

  handleGoogleUser = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const googleProfile = req.googleProfile;
    const email = googleProfile?.emails?.[0]?.value;

    if (!googleProfile || !email) {
      res.redirect(`${CLIENT_URL}/auth/google/callback?error=google_auth_failed`);
      return;
    }

    try {
      const { refreshToken } = await this._authService.googleLogin({
        googleId: googleProfile.id,
        email,
        name: googleProfile.displayName,
        profile: googleProfile.photos?.[0]?.value ?? "",
      });
      setRefreshTokenCookie(res, refreshToken);
      res.redirect(`${CLIENT_URL}/auth/google/callback`);
    } catch (error) {
      const errorCode =
        error instanceof CustomError && error.statusCode === HTTPSTATUS.FORBIDDEN
          ? "blocked"
          : "google_auth_failed";
      if (errorCode !== "blocked") {
        logger.error("Google OAuth callback failed:", error);
      }
      res.redirect(`${CLIENT_URL}/auth/google/callback?error=${errorCode}`);
    }
  });

  logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const refreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length)
      : undefined;

    await this._authService.logout(refreshToken, accessToken);
    clearRefreshTokenCookie(res);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.LOGOUT_SUCCESS));
  });

  logoutAll = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    await this._authService.logoutAll(id);
    clearRefreshTokenCookie(res);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.LOGOUT_ALL_SUCCESS));
  });

  refreshToken = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const refreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
    if (!refreshToken) {
      clearRefreshTokenCookie(res);
      throw new CustomError(AUTH.NO_REFRESH_TOKEN, HTTPSTATUS.UNAUTHORIZED);
    }

    try {
      const {
        user,
        accessToken,
        refreshToken: nextRefreshToken,
      } = await this._authService.refreshToken(refreshToken);
      setRefreshTokenCookie(res, nextRefreshToken);
      res.status(HTTPSTATUS.OK).json(new ApiResponse({ accessToken, user }));
    } catch (error) {
      clearRefreshTokenCookie(res);
      throw error;
    }
  });

  forgotPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    await this._authService.forgotPassword((req.body as ForgotPasswordRequestDTO).email);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.FORGOT_PASS_EMAIL_SENT));
  });

  resetPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    await this._authService.resetPassword(req.body as ResetPasswordRequestDTO);
    clearRefreshTokenCookie(res);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, USER.PASSWORD_UPDATE_SUCCESS));
  });

  switchRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id, role, deviceId } = requireAuthUser(req, AUTH.ACCESS_DENIED);
    const { user, accessToken, refreshToken } = await this._authService.switchRole(
      id,
      role,
      deviceId
    );
    setRefreshTokenCookie(res, refreshToken);
    res.status(HTTPSTATUS.OK).json(new ApiResponse({ accessToken, user }, AUTH.ROLE_SWITCHED));
  });
}
