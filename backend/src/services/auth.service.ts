import crypto, { randomUUID, timingSafeEqual } from "crypto";

import { inject, injectable } from "inversify";

import { googleClient, googleClientIds } from "@/config/googleOAuth";
import logger from "@/config/logger";
import {
  AUTH,
  CLIENT_URL,
  EMAIL_OTP_EXPIRY_SECONDS,
  HTTPSTATUS,
  REFRESH_EXPIRY_SECONDS,
  ROLE,
  Role,
  USER,
  WORKER,
  WORKER_STATUS,
} from "@/constants";
import { OtpPurpose, REDIS_KEYS } from "@/constants/redis";
import { IUserRepository } from "@/core/interfaces/repositories/IUserRepository";
import { AuthTokenResult, IAuthService } from "@/core/interfaces/services/IAuthService";
import { IEmailService } from "@/core/interfaces/services/IEmailService";
import { IPresenceService } from "@/core/interfaces/services/IPresenceService";
import { IRedisService } from "@/core/interfaces/services/IRedisService";
import { IStorageService } from "@/core/interfaces/services/IStorageService";
import { IWorkerService } from "@/core/interfaces/services/IWorkerService";
import { JwtTokenPayload } from "@/core/types/global/jwt";
import { TYPES } from "@/di/types";
import {
  LoginRequestDTO,
  RegisterRequestDTO,
  ResetPasswordRequestDTO,
  VerifyOtpRequestDTO,
} from "@/dtos/requests/auth.dto";
import { LoginResponseDto } from "@/dtos/responses/auth.dto";
import { otpEmailTemplate } from "@/templates/emails/otpEmailTemplate";
import { resetPasswordTemplate } from "@/templates/emails/resetPasswordTemplate";
import { IUser } from "@/types/user/user.entity";
import { IWorker } from "@/types/worker/worker.entity";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "@/utils/auth/jwt.util";
import { clearOtpRecord, saveOtpRecord, verifyOtpAttempt } from "@/utils/auth/otp-store.util";
import { generateOtp6Digit, hashOtp } from "@/utils/auth/otp.util";
import { comparePassword, hashPassword } from "@/utils/auth/password.util";
import { getSessionRevocationState, revokeUserSessions } from "@/utils/auth/session.util";
import CustomError from "@/utils/customError";

interface PendingRegistration {
  name: string;
  email: string;
  passwordHash: string;
  otpHash: string;
}

@injectable()
export class AuthService implements IAuthService {
  constructor(
    @inject(TYPES.UserRepository) private _userRepository: IUserRepository,
    @inject(TYPES.WorkerService) private _workerService: IWorkerService,
    @inject(TYPES.StorageService) private _storageService: IStorageService,
    @inject(TYPES.RedisService) private _redisService: IRedisService,
    @inject(TYPES.EmailService) private _emailService: IEmailService,
    @inject(TYPES.PresenceService) private _presenceService: IPresenceService
  ) {}

  async requestRegisterOtp({ email, name, password }: RegisterRequestDTO): Promise<void> {
    if (await this._userRepository.findByEmail(email)) {
      throw new CustomError(USER.EXISTS, HTTPSTATUS.BAD_REQUEST);
    }

    const otp = generateOtp6Digit();
    const pending: PendingRegistration = {
      name,
      email,
      passwordHash: await hashPassword(password),
      otpHash: hashOtp(OtpPurpose.REGISTER, email, otp),
    };

    await this.sendRegisterOtpEmail(
      email,
      otp,
      "Verify your Workzy account",
      "Verify your Workzy account",
      "Welcome to Workzy! Use the verification code below to complete your signup."
    );

    await saveOtpRecord(
      this._redisService,
      OtpPurpose.REGISTER,
      email,
      pending,
      EMAIL_OTP_EXPIRY_SECONDS
    );
  }

  async verifyRegistrationOtp({ email, otp }: VerifyOtpRequestDTO): Promise<AuthTokenResult> {
    const pending = await verifyOtpAttempt<PendingRegistration>(this._redisService, {
      purpose: OtpPurpose.REGISTER,
      identifier: email,
      otp,
      ttlSeconds: EMAIL_OTP_EXPIRY_SECONDS,
      tooManyMessage: AUTH.TOO_MANY_OTP_ATTEMPTS_REGISTER,
    });

    if (await this._userRepository.findByEmail(email)) {
      await clearOtpRecord(this._redisService, OtpPurpose.REGISTER, email);
      throw new CustomError(USER.EXISTS, HTTPSTATUS.BAD_REQUEST);
    }

    const user = await this._userRepository.create({
      name: pending.name,
      email: pending.email,
      password: pending.passwordHash,
    });
    const [tokens] = await Promise.all([
      this.createTokenResult(user),
      clearOtpRecord(this._redisService, OtpPurpose.REGISTER, email),
    ]);

    return tokens;
  }

  async resendRegisterOtp(email: string): Promise<void> {
    const pendingValue = await this._redisService.get(
      REDIS_KEYS.AUTH.OTP(OtpPurpose.REGISTER, email)
    );
    if (!pendingValue) {
      throw new CustomError(AUTH.OTP_EXPIRED, HTTPSTATUS.BAD_REQUEST);
    }

    const pending = JSON.parse(pendingValue) as PendingRegistration;
    const otp = generateOtp6Digit();
    pending.otpHash = hashOtp(OtpPurpose.REGISTER, email, otp);

    await this.sendRegisterOtpEmail(
      email,
      otp,
      "Your new Workzy verification code",
      "New Verification Code",
      "Use the new code below to complete your Workzy account verification."
    );

    await saveOtpRecord(
      this._redisService,
      OtpPurpose.REGISTER,
      email,
      pending,
      EMAIL_OTP_EXPIRY_SECONDS
    );
  }

  async login({ email, password }: LoginRequestDTO): Promise<AuthTokenResult> {
    const user = await this._userRepository.findByEmail(email);
    if (!user) {
      throw new CustomError(AUTH.INVALID_CREDENTIALS, HTTPSTATUS.BAD_REQUEST);
    }
    if (user.isBlocked) {
      throw new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN);
    }

    if (!(await comparePassword(password, user.password))) {
      throw new CustomError(AUTH.INVALID_CREDENTIALS, HTTPSTATUS.BAD_REQUEST);
    }
    return this.createTokenResult(user);
  }

  async googleLogin(idToken: string): Promise<AuthTokenResult> {
    let payload;
    try {
      if (googleClientIds.length === 0) {
        throw new Error("GOOGLE_CLIENT_ID is not configured");
      }

      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: googleClientIds,
      });
      payload = ticket.getPayload();
    } catch (error) {
      logger.warn("Google ID token verification failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      throw new CustomError(AUTH.GOOGLE_AUTH_ERROR, HTTPSTATUS.UNAUTHORIZED);
    }

    if (!payload?.email || payload.email_verified !== true) {
      throw new CustomError(AUTH.GOOGLE_NOT_PROVIDED, HTTPSTATUS.UNAUTHORIZED);
    }

    const email = payload.email.trim().toLowerCase();
    let user = await this._userRepository.findByGoogleId(payload.sub);

    if (!user) {
      user = await this._userRepository.findByEmail(email);
      if (user) {
        if (user.googleId && user.googleId !== payload.sub) {
          throw new CustomError(AUTH.GOOGLE_AUTH_ERROR, HTTPSTATUS.BAD_REQUEST);
        }
        user.googleId = payload.sub;
        if (!user.profileImage && payload.picture) {
          user.profileImage = payload.picture;
        }
        await user.save();
      } else {
        const password = await hashPassword(crypto.randomBytes(32).toString("hex"));
        user = await this._userRepository.create({
          name: (payload.name?.trim() || email.split("@")[0]).slice(0, 30),
          email,
          googleId: payload.sub,
          profileImage: payload.picture || "",
          password,
          role: ROLE.USER,
        });
      }
    }

    if (user.isBlocked) {
      throw new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN);
    }
    return this.createTokenResult(user);
  }

  async logout(refreshToken?: string, accessToken?: string): Promise<void> {
    let refreshPayload: JwtTokenPayload | null = null;
    if (refreshToken) {
      try {
        refreshPayload = verifyRefreshToken(refreshToken);
      } catch {
        // Missing or expired refresh token should not block logout.
      }
    }

    const accessPayload = accessToken ? this.decodeAccessToken(accessToken) : null;
    const payload = accessPayload ?? refreshPayload;
    const tasks: Promise<unknown>[] = [];

    if (payload?.id && payload.deviceId) {
      tasks.push(
        this._redisService.set(
          REDIS_KEYS.AUTH.DEVICE_LOGGED_OUT_AT(payload.id, payload.deviceId),
          Math.floor(Date.now() / 1000).toString(),
          REFRESH_EXPIRY_SECONDS
        ),
        this._presenceService.forceOffline(payload.id)
      );

      if (payload.role === ROLE.WORKER) {
        tasks.push(
          this._workerService.getWorkerByUserId(payload.id).then((worker) => {
            if (worker) {
              return this._presenceService.forceOffline(worker._id.toString());
            }
          })
        );
      }
    }

    if (accessToken && accessPayload?.exp) {
      const ttlSeconds = Math.max(1, accessPayload.exp - Math.floor(Date.now() / 1000));
      tasks.push(
        this._redisService.set(
          REDIS_KEYS.AUTH.BLACKLISTED_TOKEN(accessToken),
          "revoked",
          ttlSeconds
        )
      );
    }

    await Promise.all(tasks);
  }

  async logoutAll(userId: string): Promise<void> {
    const [, , worker] = await Promise.all([
      revokeUserSessions(this._redisService, userId),
      this._presenceService.forceOffline(userId),
      this._workerService.getWorkerByUserId(userId),
    ]);

    if (worker) {
      await this._presenceService.forceOffline(worker._id.toString());
    }
  }

  async refreshToken(refreshToken: string): Promise<AuthTokenResult> {
    let decoded: JwtTokenPayload;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      throw new CustomError(AUTH.INVALID_TOKEN, HTTPSTATUS.UNAUTHORIZED);
    }

    if (!decoded.id || !decoded.role || !decoded.deviceId) {
      throw new CustomError(AUTH.INVALID_TOKEN, HTTPSTATUS.UNAUTHORIZED);
    }

    const state = await getSessionRevocationState(this._redisService, {
      userId: decoded.id,
      deviceId: decoded.deviceId,
      issuedAt: decoded.iat,
    });
    if (state === "blocked") {
      throw new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN);
    }
    if (state === "revoked") {
      throw new CustomError(AUTH.INVALID_TOKEN, HTTPSTATUS.UNAUTHORIZED);
    }

    const user = await this._userRepository.findById(decoded.id);
    if (!user) {
      throw new CustomError(USER.NOT_FOUND, HTTPSTATUS.UNAUTHORIZED);
    }
    if (user.isBlocked) {
      throw new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN);
    }

    return this.createTokenResult(user, decoded.deviceId);
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this._userRepository.findByEmail(email);
    if (!user) {
      return;
    }

    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const tokenKey = REDIS_KEYS.AUTH.FORGOT_PASSWORD(email);
    await this._redisService.set(tokenKey, tokenHash, EMAIL_OTP_EXPIRY_SECONDS);

    const resetLink = `${CLIENT_URL}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;
    const sent = await this._emailService.sendEmail({
      to: email,
      subject: "Password Reset Request - Workzy",
      html: resetPasswordTemplate(resetLink, EMAIL_OTP_EXPIRY_SECONDS / 60),
      text: `Reset your Workzy password using this link: ${resetLink} (valid for ${EMAIL_OTP_EXPIRY_SECONDS / 60} minutes).`,
    });

    if (!sent) {
      await this._redisService.delete(tokenKey);
      throw new CustomError(AUTH.EMAIL_FAILED, HTTPSTATUS.BAD_REQUEST);
    }
  }

  async resetPassword(dto: ResetPasswordRequestDTO): Promise<void> {
    const { email } = dto;
    const storedHash = await this._redisService.get(REDIS_KEYS.AUTH.FORGOT_PASSWORD(email));
    const receivedHash = crypto.createHash("sha256").update(dto.token).digest("hex");
    if (
      !storedHash ||
      storedHash.length !== receivedHash.length ||
      !timingSafeEqual(Buffer.from(storedHash), Buffer.from(receivedHash))
    ) {
      throw new CustomError(AUTH.TOKEN_EXPIRED, HTTPSTATUS.BAD_REQUEST);
    }

    const user = await this._userRepository.findByEmail(email);
    if (!user) {
      throw new CustomError(USER.NOT_FOUND, HTTPSTATUS.NOT_FOUND);
    }
    if (user.isBlocked) {
      throw new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN);
    }

    user.password = await hashPassword(dto.password);
    await Promise.all([
      user.save(),
      this._redisService.delete(REDIS_KEYS.AUTH.FORGOT_PASSWORD(email)),
      this.logoutAll(user._id.toString()),
    ]);
  }

  async switchRole(userId: string, currentRole: Role, deviceId?: string): Promise<AuthTokenResult> {
    const nextRole = currentRole === ROLE.WORKER ? ROLE.USER : ROLE.WORKER;
    const [user, worker] = await Promise.all([
      this._userRepository.findById(userId),
      nextRole === ROLE.WORKER
        ? this._workerService.getWorkerByUserId(userId)
        : Promise.resolve(null),
    ]);

    if (!user) {
      throw new CustomError(USER.NOT_FOUND, HTTPSTATUS.NOT_FOUND);
    }
    if (user.isBlocked) {
      throw new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN);
    }
    if (nextRole === ROLE.WORKER) {
      if (!worker) {
        throw new CustomError(WORKER.PROFILE_NOT_FOUND, HTTPSTATUS.NOT_FOUND);
      }
      if (worker.status !== WORKER_STATUS.VERIFIED) {
        throw new CustomError(WORKER.VERIFIED_REQUIRED, HTTPSTATUS.FORBIDDEN);
      }
    }

    return this.createTokenResult(user, deviceId ?? randomUUID(), nextRole, worker);
  }

  async issueTokensForUser(user: IUser, deviceId?: string): Promise<AuthTokenResult> {
    return this.createTokenResult(user, deviceId ?? randomUUID());
  }

  async isUserBlocked(userId: string): Promise<boolean> {
    const user = await this._userRepository.findById(userId);
    return !user || user.isBlocked;
  }

  async getUserByRoleAndId(role: Role, id: string): Promise<IUser | null> {
    return this._userRepository.getUserByRoleAndId(role, id);
  }

  async getUserInfo(userId: string, role: Role): Promise<LoginResponseDto | null> {
    const [user, worker] = await Promise.all([
      this._userRepository.findById(userId),
      this._workerService.getWorkerByUserId(userId),
    ]);
    if (!user) {
      return null;
    }

    const userData = {
      ...user.toObject(),
      workerData:
        worker?.status === WORKER_STATUS.VERIFIED
          ? {
              _id: worker._id.toString(),
              displayName: worker.displayName,
              profileImage: worker.profileImage,
            }
          : undefined,
      role,
    };
    return LoginResponseDto.fromEntity(userData, this._storageService);
  }

  private async sendRegisterOtpEmail(
    to: string,
    otp: string,
    subject: string,
    title: string,
    description: string
  ): Promise<void> {
    const expiryMinutes = EMAIL_OTP_EXPIRY_SECONDS / 60;
    const sent = await this._emailService.sendEmail({
      to,
      subject,
      html: otpEmailTemplate(otp, expiryMinutes, { title, description }),
      text: `Your Workzy verification code is: ${otp}. It expires in ${expiryMinutes} minutes.`,
    });

    if (!sent) {
      throw new CustomError(AUTH.EMAIL_FAILED, HTTPSTATUS.BAD_REQUEST);
    }
  }

  private async createTokenResult(
    user: IUser,
    deviceId: string = randomUUID(),
    role: Role = user.role,
    preloadedWorker?: IWorker | null
  ): Promise<AuthTokenResult> {
    const userData = user.toObject() as IUser & {
      workerData?: { _id: string; displayName: string; profileImage?: string };
    };
    userData.role = role;

    if (role === ROLE.WORKER) {
      const worker =
        preloadedWorker !== undefined
          ? preloadedWorker
          : await this._workerService.getWorkerByUserId(user._id.toString());
      if (worker) {
        userData.workerData = {
          _id: worker._id.toString(),
          displayName: worker.displayName,
          profileImage: worker.profileImage,
        };
      }
    }

    const responseUser = await LoginResponseDto.fromEntity(userData, this._storageService);
    const payload: JwtTokenPayload = {
      id: user._id.toString(),
      role,
      deviceId,
      workerId: userData.workerData?._id,
    };
    return {
      user: responseUser,
      accessToken: generateAccessToken(payload),
      refreshToken: generateRefreshToken(payload),
    };
  }

  private decodeAccessToken(token: string): JwtTokenPayload | null {
    try {
      return verifyAccessToken(token);
    } catch {
      return null;
    }
  }
}
