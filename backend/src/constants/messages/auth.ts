export const AUTH = {
  ALL_FIELDS_REQUIRED: "All fields are required",
  INVALID_INPUT: "Invalid inputs",
  INVALID_CREDENTIALS: "Invalid credentials",
  INVALID_PASSWORD: "Incorrect Password",

  INVALID_OTP: "Invalid OTP",
  INVALID_OTP_REMAINING: (remaining: number) =>
    `Invalid OTP. ${remaining} attempt${remaining > 1 ? "s" : ""} remaining.`,
  TOO_MANY_OTP_ATTEMPTS: "Too many failed OTP attempts. Please request a new one.",
  TOO_MANY_OTP_ATTEMPTS_REGISTER: "Too many invalid OTP attempts. Please register again.",
  OTP_EXPIRED: "OTP has expired .pls register again!",
  OTP_VERIFIED: "OTP verified successfully",

  OTP_SENT: `User OTP sent successfully.Please verify within 15 minutes`,
  OTP_RESENT: "User OTP resent successfully",
  OTP_EXP_INVALID: "OTP expiration time is invalid",
  FORGOT_PASS_FAILED: "Password reset failed",
  RESEND_OTP_FAILED: "Error while resend OTP.",

  FORGOT_PASS_EMAIL_SENT:
    "A password reset link has been sent to your email. Please check your inbox to continue.",
  EMAIL_FAILED: "Failed to send OTP. Please try again later",
  PASSWORD_UPDATED: "Password updated successfully",

  NO_REFRESH_TOKEN: "No refresh token found",
  INVALID_TOKEN: "Invalid or expired token",
  GOOGLE_NOT_PROVIDED: "Google account details not provided",
  GOOGLE_AUTH_ERROR: "Error while google authentication",

  LOGIN_SUCCESS: "User logged in successfully",
  LOGOUT_SUCCESS: "User logged out successfully",
  LOGOUT_ALL_SUCCESS: "Logged out from all devices",
  ROLE_SWITCHED: "Role switched successfully",
  REGISTER_SUCCESS: "User registered successfully",
  TOKEN_EXPIRED: "Authentication token has expired",
  TOKEN_INVALID: "Invalid or expired access token",
  UNAUTHORIZED: "Unauthorized access",
  WEAK_PASSWORD: "Please enter strong password",

  PHONE_BELONG_ANOTHER: "Phone number is belongs to another User",
  SAME_PHONE: "This is already your current phone number",
  ACCESS_DENIED: "Access denied",
};
export const EMAIL = {
  INVALID: "Invalid email ",
  NOT_VERIFIED: "Email not verified. Please verify your OTP.",
  BELONG_ANOTHER: "Email is belongs to another User",
  SAME_EMAIL: "This is already your current email",
  CHANGE_LIMIT_EXCEEDED: (limit: number, days: number) =>
    `You can change your email up to ${limit} times within a ${days}-day period.`,
};
