export enum OtpPurpose {
  REGISTER = "register",
  PASSWORD_RESET = "password_reset",
  EMAIL_CHANGE = "email_change",
  PHONE_CHANGE = "phone_change",
}

export const REDIS_KEYS = {
  // Presence
  PRESENCE: {
    ONLINE: "presence:online",
    LAST_SEEN: "presence:lastSeen",
  },

  // Categories
  CATEGORY: {
    LIST: (parentId: string | null, status: string, page: number, limit: number, search?: string) =>
      `categories:list:${parentId || "root"}:${status}:${page}:${limit}:${search || "all"}`,

    TRENDING: (limit: number) => `categories:trending:${limit}`,

    PUBLIC_SERVICES: (categoryId: string | null, limit: number, sortBy: string, cursor?: string) =>
      `public:services:${categoryId || "all"}:${limit}:${sortBy || "newest"}:${cursor || "none"}`,

    LIST_PREFIX: "categories:list",

    TRENDING_PREFIX: "categories:trending",

    PUBLIC_SERVICES_PREFIX: "public:services",
  },

  // Booking
  BOOKING: {
    OTP: (bookingId: string) => `booking-otp:${bookingId}`,
    DAY_OTP: (bookingId: string, dayIndex: number) => `booking-day-otp:${bookingId}:${dayIndex}`,
    REWORK_OTP: (bookingId: string) => `booking-rework-otp:${bookingId}`,
  },

  AUTH: {
    OTP: (purpose: OtpPurpose, identifier: string) => `auth:otp:${purpose}:${identifier}`,
    OTP_ATTEMPTS: (purpose: OtpPurpose, identifier: string) =>
      `auth:otp_attempts:${purpose}:${identifier}`,
    EMAIL_CHANGE_LIMIT: (userId: string) => `auth:email_change_limit:${userId}`,
    FORGOT_PASSWORD: (email: string) => `forgotPassword:${email}`,
    BLOCKED_USER: (userId: string) => `blocked_user:${userId}`,
    USER_LOGGED_OUT_AT: (userId: string) => `auth:logged_out_at:${userId}`,
    DEVICE_LOGGED_OUT_AT: (userId: string, deviceId: string) =>
      `auth:logged_out_at:${userId}:${deviceId}`,
    BLACKLISTED_TOKEN: (token: string) => `auth:blacklisted_token:${token}`,
  },
} as const;

export const EMAIL_CHANGE_WINDOW_SECONDS = 7 * 24 * 60 * 60;
