import { REFRESH_EXPIRY_SECONDS } from "@/constants";
import { REDIS_KEYS } from "@/constants/redis";
import { IRedisService } from "@/core/interfaces/services/IRedisService";

export async function revokeUserSessions(
  redis: IRedisService,
  userId: string,
  ttlSeconds = REFRESH_EXPIRY_SECONDS,
  revokedAtSeconds = Math.floor(Date.now() / 1000)
): Promise<void> {
  await redis.set(
    REDIS_KEYS.AUTH.USER_LOGGED_OUT_AT(userId),
    revokedAtSeconds.toString(),
    ttlSeconds
  );
}

export async function getSessionRevocationState(
  redis: Pick<IRedisService, "get">,
  params: {
    userId: string;
    deviceId?: string;
    issuedAt?: number;
    accessToken?: string;
  }
): Promise<"ok" | "revoked" | "blocked"> {
  const { userId, deviceId, issuedAt, accessToken } = params;

  const [blocked, userLoggedOutAt, deviceLoggedOutAt, blacklisted] = await Promise.all([
    redis.get(REDIS_KEYS.AUTH.BLOCKED_USER(userId)),
    redis.get(REDIS_KEYS.AUTH.USER_LOGGED_OUT_AT(userId)),
    deviceId ? redis.get(REDIS_KEYS.AUTH.DEVICE_LOGGED_OUT_AT(userId, deviceId)) : null,
    accessToken ? redis.get(REDIS_KEYS.AUTH.BLACKLISTED_TOKEN(accessToken)) : null,
  ]);

  const isLoggedOut =
    issuedAt !== undefined &&
    ((userLoggedOutAt && issuedAt < Number(userLoggedOutAt)) ||
      (deviceLoggedOutAt && issuedAt < Number(deviceLoggedOutAt)));

  if (blacklisted || isLoggedOut) {
    return "revoked";
  }

  if (blocked) {
    return "blocked";
  }

  return "ok";
}
