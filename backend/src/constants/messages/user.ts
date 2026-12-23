export const USER = {
  NOT_FOUND: "User not found",
  ID_REQUIRED: "User ID is required",
  STATUS_UPDATE_FAILED: "Failed to update user status",
  STATUS_CHANGED: "User status changed successfully",

  EXISTS: "User already exists",
  BLOCKED: "This account is blocked by Admin.",
  SIGNUP_EXPIRED: "Signup session expired",
  PASSWORD_UPDATE_SUCCESS: "Password updated successfully",
  UNBLOCKED: "User unblocked successfully",
  BLOCKED_SUCCESS: "User blocked successfully",
  UPDATE_FAILED: "Failed to update user profile",
  PROFILE_SUCCESS: "Profile updated successfully",
  CONTACT_UPDATED: (type: "email" | "phone") => `${type} Updated successfully`,
};
