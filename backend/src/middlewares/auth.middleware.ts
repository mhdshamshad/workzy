import { NextFunction, Request, Response } from "express";

import logger from "@/config/logger";
import redisClient from "@/config/redisClient";
import { AUTH, HTTPSTATUS, Role, USER } from "@/constants";
import { verifyAccessToken } from "@/utils/auth/jwt.util";
import { getSessionRevocationState } from "@/utils/auth/session.util";
import CustomError from "@/utils/customError";

function getBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  return authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;
}

async function checkAccessSessionState(
  token: string,
  userId: string,
  iat?: number,
  deviceId?: string
): Promise<"ok" | "revoked" | "blocked"> {
  if (!redisClient.isOpen) {
    return "ok";
  }

  return getSessionRevocationState(redisClient, {
    userId,
    deviceId,
    issuedAt: iat,
    accessToken: token,
  });
}

export const authenticate = (roles: Array<Role>) => {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = getBearerToken(req);
      if (!token) {
        return next(new CustomError(AUTH.UNAUTHORIZED, HTTPSTATUS.UNAUTHORIZED));
      }

      const decoded = verifyAccessToken(token);
      const state = await checkAccessSessionState(token, decoded.id, decoded.iat, decoded.deviceId);

      if (state === "revoked") {
        return next(new CustomError(AUTH.TOKEN_INVALID, HTTPSTATUS.UNAUTHORIZED));
      }
      if (state === "blocked") {
        return next(new CustomError(USER.BLOCKED, HTTPSTATUS.FORBIDDEN));
      }

      req.user = decoded;

      if (roles.length && (!req.user || !roles.includes(req.user.role))) {
        logger.debug(req.user.role, roles);
        return next(new CustomError(AUTH.ACCESS_DENIED, HTTPSTATUS.FORBIDDEN));
      }
      next();
    } catch {
      return next(new CustomError(AUTH.TOKEN_INVALID, HTTPSTATUS.UNAUTHORIZED));
    }
  };
};

export const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return next();
    }

    const decoded = verifyAccessToken(token);
    const state = await checkAccessSessionState(token, decoded.id, decoded.iat, decoded.deviceId);
    if (state !== "ok") {
      return next();
    }

    req.user = decoded;
    return next();
  } catch (error) {
    logger.warn("Optional auth failed:", error);
    return next();
  }
};
