import { AUTH, HTTPSTATUS } from "@/constants";
import { OtpPurpose, REDIS_KEYS } from "@/constants/redis";
import { IRedisService } from "@/core/interfaces/services/IRedisService";
import CustomError from "@/utils/customError";

import { verifyOtpHash } from "./otp.util";

const MAX_OTP_ATTEMPTS = 5;

export async function saveOtpRecord<T extends { otpHash: string }>(
  redis: IRedisService,
  purpose: OtpPurpose,
  identifier: string,
  payload: T,
  ttlSeconds: number
): Promise<void> {
  await Promise.all([
    redis.set(REDIS_KEYS.AUTH.OTP(purpose, identifier), JSON.stringify(payload), ttlSeconds),
    redis.delete(REDIS_KEYS.AUTH.OTP_ATTEMPTS(purpose, identifier)),
  ]);
}

export async function clearOtpRecord(
  redis: IRedisService,
  purpose: OtpPurpose,
  identifier: string
): Promise<void> {
  await Promise.all([
    redis.delete(REDIS_KEYS.AUTH.OTP(purpose, identifier)),
    redis.delete(REDIS_KEYS.AUTH.OTP_ATTEMPTS(purpose, identifier)),
  ]);
}

export async function verifyOtpAttempt<T extends { otpHash: string }>(
  redis: IRedisService,
  params: {
    purpose: OtpPurpose;
    identifier: string;
    otp: string;
    ttlSeconds: number;
    tooManyMessage?: string;
  }
): Promise<T> {
  const { purpose, identifier, otp, ttlSeconds, tooManyMessage } = params;
  const otpKey = REDIS_KEYS.AUTH.OTP(purpose, identifier);
  const [raw, attempts] = await Promise.all([
    redis.get(otpKey),
    redis.incr(REDIS_KEYS.AUTH.OTP_ATTEMPTS(purpose, identifier), ttlSeconds),
  ]);

  if (attempts > MAX_OTP_ATTEMPTS) {
    await clearOtpRecord(redis, purpose, identifier);
    throw new CustomError(
      tooManyMessage ?? AUTH.TOO_MANY_OTP_ATTEMPTS,
      HTTPSTATUS.TOO_MANY_REQUESTS
    );
  }
  if (!raw) {
    throw new CustomError(AUTH.OTP_EXPIRED, HTTPSTATUS.BAD_REQUEST);
  }

  const payload = JSON.parse(raw) as T;
  if (!verifyOtpHash(purpose, identifier, otp, payload.otpHash)) {
    const remaining = MAX_OTP_ATTEMPTS - attempts;
    if (remaining <= 0) {
      await clearOtpRecord(redis, purpose, identifier);
      throw new CustomError(
        tooManyMessage ?? AUTH.TOO_MANY_OTP_ATTEMPTS,
        HTTPSTATUS.TOO_MANY_REQUESTS
      );
    }
    throw new CustomError(AUTH.INVALID_OTP_REMAINING(remaining), HTTPSTATUS.BAD_REQUEST);
  }

  return payload;
}
