import { inject, injectable } from "inversify";
import { Types } from "mongoose";
import validator from "validator";

import {
  AUTH,
  EMAIL,
  EMAIL_OTP_EXPIRY_SECONDS,
  HTTPSTATUS,
  NOTIFICATION_TEMPLATES,
  REFRESH_EXPIRY_SECONDS,
  USER,
} from "@/constants";
import { EMAIL_CHANGE_WINDOW_SECONDS, OtpPurpose, REDIS_KEYS } from "@/constants/redis";
import { IBookingRepository } from "@/core/interfaces/repositories/IBookingRepository";
import { IDisputeRepository } from "@/core/interfaces/repositories/IDisputeRepository";
import { IUserRepository } from "@/core/interfaces/repositories/IUserRepository";
import { AuthTokenResult, IAuthService } from "@/core/interfaces/services/IAuthService";
import { IEmailService } from "@/core/interfaces/services/IEmailService";
import { INotificationService } from "@/core/interfaces/services/INotificationService";
import { IRedisService } from "@/core/interfaces/services/IRedisService";
import { IStorageService } from "@/core/interfaces/services/IStorageService";
import { IUserService } from "@/core/interfaces/services/IUserService";
import { TYPES } from "@/di/types";
import {
  ChangePasswordDto,
  UserProfileRequestDto,
  VerifyOtpDto,
} from "@/dtos/requests/profile.dto";
import { UsersResponseDTO } from "@/dtos/responses/admin/users.dto";
import { UserProfileResponseDto } from "@/dtos/responses/user.dto";
import { otpEmailTemplate } from "@/templates/emails/otpEmailTemplate";
import { PaginatedResult } from "@/types/common/pagination";
import { IUser } from "@/types/user/user.entity";
import { UserListQuery } from "@/types/user/user.query";
import { clearOtpRecord, saveOtpRecord, verifyOtpAttempt } from "@/utils/auth/otp-store.util";
import { generateOtp6Digit, hashOtp } from "@/utils/auth/otp.util";
import { comparePassword, hashPassword } from "@/utils/auth/password.util";
import { revokeUserSessions } from "@/utils/auth/session.util";
import CustomError from "@/utils/customError";
import { getEntityOrThrow } from "@/utils/getEntityOrThrow";
import { extractKeyFromUrl } from "@/utils/upload";

interface PendingContactOtp {
  userId: string;
  otpHash: string;
}

const MAX_EMAIL_CHANGES_PER_WINDOW = 2;

@injectable()
export class UserService implements IUserService {
  constructor(
    @inject(TYPES.UserRepository) private _userRepository: IUserRepository,
    @inject(TYPES.RedisService) private _redisService: IRedisService,
    @inject(TYPES.EmailService) private _emailService: IEmailService,
    @inject(TYPES.StorageService) private _storageService: IStorageService,
    @inject(TYPES.NotificationService) private _notificationService: INotificationService,
    @inject(TYPES.BookingRepository) private _bookingRepository: IBookingRepository,
    @inject(TYPES.DisputeRepository) private _disputeRepository: IDisputeRepository,
    @inject(TYPES.AuthService) private _authService: IAuthService
  ) {}

  async findByEmail(email: string): Promise<IUser | null> {
    return this._userRepository.findByEmail(email);
  }

  async listUsers(query: UserListQuery): Promise<PaginatedResult<UsersResponseDTO>> {
    const { data, total } = await this._userRepository.listUsers(query);
    return {
      data: await UsersResponseDTO.fromEntities(data, this._storageService),
      total,
    };
  }

  async toggleUserStatus(userId: string): Promise<string> {
    const user = await getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND);
    const newStatus = !user.isBlocked;

    await this._userRepository.update(userId, { isBlocked: newStatus });

    if (newStatus) {
      await Promise.all([
        this._redisService.set(REDIS_KEYS.AUTH.BLOCKED_USER(userId), "1"),
        revokeUserSessions(this._redisService, userId),
      ]);
      void this._notificationService.createNotification(
        userId,
        NOTIFICATION_TEMPLATES.ACCOUNT_BLOCKED()
      );
    } else {
      await Promise.all([
        this._redisService.delete(REDIS_KEYS.AUTH.BLOCKED_USER(userId)),
        this._redisService.delete(REDIS_KEYS.AUTH.USER_LOGGED_OUT_AT(userId)),
      ]);
      void this._notificationService.createNotification(
        userId,
        NOTIFICATION_TEMPLATES.ACCOUNT_UNBLOCKED()
      );
    }
    return newStatus ? USER.BLOCKED_SUCCESS : USER.UNBLOCKED;
  }

  async getUserById(userId: string): Promise<UserProfileResponseDto> {
    const user = await getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND);
    return UserProfileResponseDto.fromEntity(user, this._storageService);
  }

  async getUserStats(userId: string): Promise<{
    totalBookings: number;
    totalSpent: number;
    totalDisputes: number;
  }> {
    const [bookingStats, totalDisputes] = await Promise.all([
      this._bookingRepository.getUserBookingStats(userId),
      this._disputeRepository.countDocuments({ userId: new Types.ObjectId(userId) }),
    ]);
    return {
      ...bookingStats,
      totalDisputes,
    };
  }

  async updateProfileImage(userId: string, url: string): Promise<string> {
    const user = await getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND);

    const profileImage = extractKeyFromUrl(url);
    const updatedUser = await this._userRepository.update(user.id, { profileImage });
    if (!updatedUser?.profileImage) {
      throw new CustomError(USER.UPDATE_FAILED, HTTPSTATUS.BAD_REQUEST);
    }
    if (user.profileImage?.includes("private/user/profiles")) {
      void this._storageService.deleteFile(user.profileImage);
    }
    return this._storageService.generateSignedUrl(updatedUser.profileImage);
  }

  async updateProfile(
    userId: string,
    data: UserProfileRequestDto
  ): Promise<UserProfileResponseDto> {
    const user = await this._userRepository.findOneAndUpdate(
      {
        _id: new Types.ObjectId(userId),
        isBlocked: false,
      },
      data
    );
    if (!user) {
      throw new CustomError(USER.UPDATE_FAILED, HTTPSTATUS.BAD_REQUEST);
    }
    return UserProfileResponseDto.fromEntity(user, this._storageService);
  }

  async confirmOtpAndUpdateContact(
    userId: string,
    data: VerifyOtpDto
  ): Promise<{ user: UserProfileResponseDto; message: string }> {
    const { contact, otp, type } = data;
    const purpose = type === "email" ? OtpPurpose.EMAIL_CHANGE : OtpPurpose.PHONE_CHANGE;
    const identifier = type === "email" ? contact.trim().toLowerCase() : contact.trim();

    const pending = await verifyOtpAttempt<PendingContactOtp>(this._redisService, {
      purpose,
      identifier,
      otp,
      ttlSeconds: EMAIL_OTP_EXPIRY_SECONDS,
      tooManyMessage: AUTH.TOO_MANY_OTP_ATTEMPTS,
    });

    if (pending.userId !== userId) {
      throw new CustomError(AUTH.UNAUTHORIZED, HTTPSTATUS.UNAUTHORIZED);
    }

    const updatedUser =
      type === "email"
        ? await this._userRepository.findByIdAndUpdate(userId, { email: identifier })
        : await this._userRepository.findByIdAndUpdate(userId, { phone: identifier });

    if (!updatedUser) {
      throw new CustomError(USER.UPDATE_FAILED, HTTPSTATUS.BAD_REQUEST);
    }

    const cleanupTasks: Promise<unknown>[] = [
      clearOtpRecord(this._redisService, purpose, identifier),
    ];
    if (type === "email") {
      cleanupTasks.push(
        this._redisService.incr(
          REDIS_KEYS.AUTH.EMAIL_CHANGE_LIMIT(userId),
          EMAIL_CHANGE_WINDOW_SECONDS
        )
      );
    }
    await Promise.all(cleanupTasks);

    return {
      user: await UserProfileResponseDto.fromEntity(updatedUser, this._storageService),
      message: USER.CONTACT_UPDATED(type),
    };
  }

  async updatePassword(
    userId: string,
    passwordDto: ChangePasswordDto,
    deviceId?: string
  ): Promise<AuthTokenResult> {
    const { currentPassword, newPassword } = passwordDto;
    const user = await getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND);
    const isPasswordValid = await comparePassword(currentPassword, user.password);
    if (!isPasswordValid) {
      throw new CustomError(AUTH.INVALID_PASSWORD, HTTPSTATUS.BAD_REQUEST);
    }

    const invalidationCutoff = Math.floor(Date.now() / 1000) - 1;
    const hashedPassword = await hashPassword(newPassword);
    const [updatedUser] = await Promise.all([
      this._userRepository.findByIdAndUpdate(userId, { password: hashedPassword }),
      revokeUserSessions(this._redisService, userId, REFRESH_EXPIRY_SECONDS, invalidationCutoff),
    ]);

    return this._authService.issueTokensForUser(updatedUser ?? user, deviceId);
  }

  async requestChangePhone(userId: string, phone: string): Promise<boolean> {
    const normalizedPhone = phone.trim();
    if (!validator.isMobilePhone(normalizedPhone)) {
      throw new CustomError(AUTH.INVALID_INPUT, HTTPSTATUS.BAD_REQUEST);
    }

    const [user, existing] = await Promise.all([
      getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND),
      this._userRepository.findOne({ phone: normalizedPhone, _id: { $ne: userId } }),
    ]);
    if (normalizedPhone === user.phone) {
      throw new CustomError(AUTH.SAME_PHONE, HTTPSTATUS.BAD_REQUEST);
    }
    if (existing) {
      throw new CustomError(AUTH.PHONE_BELONG_ANOTHER, HTTPSTATUS.BAD_REQUEST);
    }

    await this.issueContactOtp(userId, OtpPurpose.PHONE_CHANGE, normalizedPhone, user.email, {
      subject: "Verify Phone Number Change - Workzy",
      title: "Verify Phone Number Change",
      description: "Use the code below to confirm your new phone number on Workzy.",
      textPrefix: "Your Workzy verification OTP is",
    });

    return true;
  }

  async requestChangeEmail(userId: string, email: string): Promise<boolean> {
    const [user, existing, emailChanges] = await Promise.all([
      getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND),
      this._userRepository.findByEmail(email),
      this._redisService.get(REDIS_KEYS.AUTH.EMAIL_CHANGE_LIMIT(userId)),
    ]);

    if (email === user.email) {
      throw new CustomError(EMAIL.SAME_EMAIL, HTTPSTATUS.BAD_REQUEST);
    }
    if (existing && existing._id.toString() !== userId) {
      throw new CustomError(EMAIL.BELONG_ANOTHER, HTTPSTATUS.BAD_REQUEST);
    }
    if (emailChanges && Number(emailChanges) >= MAX_EMAIL_CHANGES_PER_WINDOW) {
      throw new CustomError(
        EMAIL.CHANGE_LIMIT_EXCEEDED(
          MAX_EMAIL_CHANGES_PER_WINDOW,
          EMAIL_CHANGE_WINDOW_SECONDS / 86400
        ),
        HTTPSTATUS.TOO_MANY_REQUESTS
      );
    }

    await this.issueContactOtp(userId, OtpPurpose.EMAIL_CHANGE, email, email, {
      subject: "Verify Email Change - Workzy",
      title: "Verify New Email Address",
      description: "Use the code below to confirm your new email address on Workzy.",
      textPrefix: "Your Workzy email verification OTP is",
    });

    return true;
  }

  async resendOtp(userId: string, type: "email" | "phone", value: string): Promise<boolean> {
    const purpose = type === "email" ? OtpPurpose.EMAIL_CHANGE : OtpPurpose.PHONE_CHANGE;
    const identifier = type === "email" ? value.trim().toLowerCase() : value.trim();

    if (type === "email" && !validator.isEmail(identifier)) {
      throw new CustomError(EMAIL.INVALID, HTTPSTATUS.BAD_REQUEST);
    }
    if (type === "phone" && !validator.isMobilePhone(identifier)) {
      throw new CustomError(AUTH.INVALID_INPUT, HTTPSTATUS.BAD_REQUEST);
    }

    const [user, existingRaw] = await Promise.all([
      getEntityOrThrow(this._userRepository, userId, USER.NOT_FOUND),
      this._redisService.get(REDIS_KEYS.AUTH.OTP(purpose, identifier)),
    ]);

    if (!existingRaw) {
      throw new CustomError(AUTH.OTP_EXPIRED, HTTPSTATUS.BAD_REQUEST);
    }
    const existing = JSON.parse(existingRaw) as PendingContactOtp;
    if (existing.userId !== userId) {
      throw new CustomError(AUTH.UNAUTHORIZED, HTTPSTATUS.UNAUTHORIZED);
    }

    const recipient = type === "email" ? identifier : user.email;
    await this.issueContactOtp(userId, purpose, identifier, recipient, {
      subject: "Your New Verification OTP - Workzy",
      title: "New Verification Code",
      description: `Use the new verification code below to confirm your ${type} update on Workzy.`,
      textPrefix: "Your new Workzy verification OTP is",
    });

    return true;
  }

  private async issueContactOtp(
    userId: string,
    purpose: OtpPurpose.EMAIL_CHANGE | OtpPurpose.PHONE_CHANGE,
    identifier: string,
    recipientEmail: string,
    emailContent: {
      subject: string;
      title: string;
      description: string;
      textPrefix: string;
    }
  ): Promise<void> {
    const otp = generateOtp6Digit();
    const sent = await this._emailService.sendEmail({
      to: recipientEmail,
      subject: emailContent.subject,
      html: otpEmailTemplate(otp, EMAIL_OTP_EXPIRY_SECONDS / 60, {
        title: emailContent.title,
        description: emailContent.description,
      }),
      text: `${emailContent.textPrefix}: ${otp}`,
    });

    if (!sent) {
      throw new CustomError(AUTH.EMAIL_FAILED, HTTPSTATUS.BAD_REQUEST);
    }

    await saveOtpRecord<PendingContactOtp>(
      this._redisService,
      purpose,
      identifier,
      { userId, otpHash: hashOtp(purpose, identifier, otp) },
      EMAIL_OTP_EXPIRY_SECONDS
    );
  }
}
