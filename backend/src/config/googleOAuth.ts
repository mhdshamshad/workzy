import { OAuth2Client } from "google-auth-library";

import { GOOGLE_CLIENT_ID } from "@/constants";

export const googleClientIds = (GOOGLE_CLIENT_ID || "")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);

export const googleClient = new OAuth2Client();
