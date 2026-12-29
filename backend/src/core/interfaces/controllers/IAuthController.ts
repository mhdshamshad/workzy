import { RequestHandler } from "express";

export interface IAuthController {
  register: RequestHandler;
  verifyOTP: RequestHandler;
  resendOtp: RequestHandler;
  login: RequestHandler;
  googleLogin: RequestHandler;
  logout: RequestHandler;
  logoutAll: RequestHandler;
  refreshToken: RequestHandler;
  forgotPassword: RequestHandler;
  resetPassword: RequestHandler;
  switchRole: RequestHandler;
}
