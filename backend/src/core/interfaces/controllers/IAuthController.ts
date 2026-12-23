import { RequestHandler } from "express";

export interface IAuthController {
  register: RequestHandler;
  verifyOTP: RequestHandler;
  resendOtp: RequestHandler;
  login: RequestHandler;
  logout: RequestHandler;
  logoutAll: RequestHandler;
  refreshToken: RequestHandler;
  forgotPassword: RequestHandler;
  resetPassword: RequestHandler;
  handleGoogleUser: RequestHandler;
  switchRole: RequestHandler;
}
