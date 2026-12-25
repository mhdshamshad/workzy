import { JwtPayload } from "jsonwebtoken";

import { Role } from "@/constants";

export interface JwtTokenPayload extends JwtPayload {
  id: string;
  role: Role;
  deviceId: string;
  workerId?: string;
}
