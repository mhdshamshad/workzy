import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { inject, injectable } from "inversify";

import { AUTH, HTTPSTATUS, USER } from "@/constants";
import { IUserController } from "@/core/interfaces/controllers/IUserController";
import { IUserService } from "@/core/interfaces/services/IUserService";
import { TYPES } from "@/di/types";
import {
  ChangeEmailDto,
  ChangePasswordDto,
  ChangePhoneDto,
  ResendContactOtpDto,
  UserProfileRequestDto,
  VerifyOtpDto,
} from "@/dtos/requests/profile.dto";
import { ApiResponse } from "@/utils/apiResponse";
import { setRefreshTokenCookie } from "@/utils/auth/cookieUtils";
import { requireAuthUser } from "@/utils/auth/request-auth.util";
import CustomError from "@/utils/customError";

@injectable()
export class UserController implements IUserController {
  constructor(@inject(TYPES.UserService) private _userService: IUserService) {}

  uploadImage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    const { url } = req.body as { url?: string };
    if (!url) {
      throw new CustomError(USER.UPDATE_FAILED, HTTPSTATUS.BAD_REQUEST);
    }
    const imageUrl = await this._userService.updateProfileImage(id, url);
    res.status(HTTPSTATUS.OK).json(new ApiResponse({ url: imageUrl }));
  });

  changePassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id, deviceId } = requireAuthUser(req);
    const { user, accessToken, refreshToken } = await this._userService.updatePassword(
      id,
      req.body as ChangePasswordDto,
      deviceId
    );
    setRefreshTokenCookie(res, refreshToken);
    res.status(HTTPSTATUS.OK).json(new ApiResponse({ accessToken, user }, AUTH.PASSWORD_UPDATED));
  });

  changeEmail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    const { email } = req.body as ChangeEmailDto;
    await this._userService.requestChangeEmail(id, email);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.OTP_SENT));
  });

  changePhone = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    const { phone } = req.body as ChangePhoneDto;
    await this._userService.requestChangePhone(id, phone);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.OTP_SENT));
  });

  resentOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    const { type, value } = req.body as ResendContactOtpDto;
    await this._userService.resendOtp(id, type, value);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(null, AUTH.OTP_RESENT));
  });

  confirmOtpAndUpdateContact = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    const { user, message } = await this._userService.confirmOtpAndUpdateContact(
      id,
      req.body as VerifyOtpDto
    );
    res.status(HTTPSTATUS.OK).json(new ApiResponse(user, message));
  });

  updateProfile = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = requireAuthUser(req);
    const user = await this._userService.updateProfile(id, req.body as UserProfileRequestDto);
    res.status(HTTPSTATUS.OK).json(new ApiResponse(user, USER.PROFILE_SUCCESS));
  });
}
