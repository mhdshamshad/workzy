import jwt from "jsonwebtoken";

import {
  ACCESS_TOKEN_SECRET,
  REFRESH_TOKEN_SECRET,
  ACCESS_EXPIRY_SECONDS,
  REFRESH_EXPIRY_SECONDS,
} from "@/constants";
import { JwtTokenPayload } from "@/core/types/global/jwt";

export const generateAccessToken = (payload: JwtTokenPayload): string => {
  return jwt.sign(payload, ACCESS_TOKEN_SECRET, {
    expiresIn: ACCESS_EXPIRY_SECONDS,
  });
};

export const generateRefreshToken = (payload: JwtTokenPayload): string => {
  return jwt.sign(payload, REFRESH_TOKEN_SECRET, {
    expiresIn: REFRESH_EXPIRY_SECONDS,
  });
};

export const verifyAccessToken = (token: string): JwtTokenPayload => {
  return jwt.verify(token, ACCESS_TOKEN_SECRET) as JwtTokenPayload;
};

export const verifyRefreshToken = (token: string): JwtTokenPayload => {
  return jwt.verify(token, REFRESH_TOKEN_SECRET) as JwtTokenPayload;
};
