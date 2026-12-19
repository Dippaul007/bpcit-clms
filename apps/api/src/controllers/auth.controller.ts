import { Request, Response, NextFunction } from "express";
import * as authService from "../services/auth.service";

function getMeta(req: Request) {
  return {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

export async function registerStudentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.registerStudent(req.body, getMeta(req));
    res.status(201).json({
      success: true,
      message: "Registration submitted. Your account is pending approval by the library administrator.",
      data: user,
    });
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.login(req.body, getMeta(req));
    res.status(200).json({
      success: true,
      message: "Login successful",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const tokens = await authService.refreshSession(req.body.refreshToken, getMeta(req));
    res.status(200).json({
      success: true,
      message: "Session refreshed",
      data: tokens,
    });
  } catch (err) {
    next(err);
  }
}

export async function logoutHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.logout(req.body.refreshToken, req.user?.id);
    res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.requestPasswordReset(req.body.email, getMeta(req));
    res.status(200).json({
      success: true,
      message: "If an account exists with that email, password reset instructions have been sent.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.resetPassword(req.body.token, req.body.newPassword, getMeta(req));
    res.status(200).json({
      success: true,
      message: "Password reset successful. Please log in with your new password.",
    });
  } catch (err) {
    next(err);
  }
}

export async function changePasswordHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.changePassword(req.user!.id, req.body, getMeta(req));
    res.status(200).json({
      success: true,
      message: "Password changed successfully. Please log in again.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getMeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const profile = await authService.getCurrentUserProfile(req.user!.id);
    res.status(200).json({
      success: true,
      message: "Profile retrieved",
      data: profile,
    });
  } catch (err) {
    next(err);
  }
}
