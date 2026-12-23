import { Request } from "express";

import { AUTH, HTTPSTATUS } from "@/constants";
import { JwtTokenPayload } from "@/core/types/global/jwt";
import CustomError from "@/utils/customError";

export function requireAuthUser(
  req: Request,
  message: string = AUTH.UNAUTHORIZED
): JwtTokenPayload {
  const user = req.user;
  if (!user?.id || !user.role) {
    throw new CustomError(message, HTTPSTATUS.UNAUTHORIZED);
  }
  return user;
}
