import type { JwtTokenPayload } from "./jwt";
import type { Profile } from "passport-google-oauth20";

declare module "express-serve-static-core" {
  interface Request {
    user?: JwtTokenPayload;
    googleProfile?: Profile;
  }
}
