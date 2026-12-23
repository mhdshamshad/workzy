import crypto from "crypto";

import { ACCESS_TOKEN_SECRET } from "@/constants";

export function generateOtp6Digit(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtp(purpose: string, identifier: string, otp: string): string {
  return crypto
    .createHmac("sha256", ACCESS_TOKEN_SECRET)
    .update(`${purpose}:${identifier}:${otp}`)
    .digest("hex");
}

export function verifyOtpHash(
  purpose: string,
  identifier: string,
  provided: string,
  expectedHash: string
): boolean {
  if (!/^\d{6}$/.test(provided) || !expectedHash) {
    return false;
  }
  const actualHash = hashOtp(purpose, identifier, provided);
  const actualBuf = Buffer.from(actualHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length !== expectedBuf.length || actualBuf.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
