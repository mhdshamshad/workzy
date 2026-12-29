import type { JwtTokenPayload } from "./jwt";

declare module "express-serve-static-core" {
  interface Request {
    user?: JwtTokenPayload;
  }
}
