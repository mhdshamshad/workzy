import { CookieOptions, Response } from "express";

import { IS_PROD, REFRESH_EXPIRY_SECONDS } from "@/constants";

export const COOKIE_NAMES = {
  REFRESH_TOKEN: "workzy_refreshToken",
} as const;

function getRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: IS_PROD ? "none" : "lax",
    partitioned: IS_PROD,
    path: "/",
  };
}

export const setRefreshTokenCookie = (res: Response, refreshToken: string) => {
  res.cookie(COOKIE_NAMES.REFRESH_TOKEN, refreshToken, {
    ...getRefreshCookieOptions(),
    maxAge: REFRESH_EXPIRY_SECONDS * 1000,
  });
};

export const clearRefreshTokenCookie = (res: Response) => {
  res.clearCookie(COOKIE_NAMES.REFRESH_TOKEN, getRefreshCookieOptions());
};
