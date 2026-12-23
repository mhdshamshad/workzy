import { Role } from "@/constants";
import {
  LoginRequestDTO,
  RegisterRequestDTO,
  ResetPasswordRequestDTO,
  VerifyOtpRequestDTO,
} from "@/dtos/requests/auth.dto";
import { LoginResponseDto } from "@/dtos/responses/auth.dto";
import { IUser } from "@/types/user/user.entity";

export interface GoogleUserData {
  googleId: string;
  email: string;
  name: string;
  profile: string;
}

export interface AuthTokenResult {
  user: LoginResponseDto;
  accessToken: string;
  refreshToken: string;
}

export interface IAuthService {
  requestRegisterOtp(registerDto: RegisterRequestDTO): Promise<void>;
  verifyRegistrationOtp(dto: VerifyOtpRequestDTO): Promise<AuthTokenResult>;
  resendRegisterOtp(email: string): Promise<void>;

  login(loginDto: LoginRequestDTO): Promise<AuthTokenResult>;
  googleLogin(googleUser: GoogleUserData): Promise<AuthTokenResult>;

  logout(refreshToken?: string, accessToken?: string): Promise<void>;
  logoutAll(userId: string): Promise<void>;

  refreshToken(refreshToken: string): Promise<AuthTokenResult>;

  forgotPassword(email: string): Promise<void>;
  resetPassword(dto: ResetPasswordRequestDTO): Promise<void>;
  switchRole(userId: string, currentRole: Role, deviceId?: string): Promise<AuthTokenResult>;
  issueTokensForUser(user: IUser, deviceId?: string): Promise<AuthTokenResult>;
  isUserBlocked(userId: string): Promise<boolean>;
  getUserByRoleAndId(role: Role, id: string): Promise<IUser | null>;
  getUserInfo(userId: string, role: Role): Promise<LoginResponseDto | null>;
}
