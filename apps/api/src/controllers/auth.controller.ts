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
    const result = await authService.initiateStudentRegistration(req.body, getMeta(req));
    res.status(200).json({
      success: true,
      message: "A 6-digit verification OTP has been sent to your college email address.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyRegistrationOtpHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.verifyStudentRegistrationOtp(
      req.body.email,
      req.body.otp,
      getMeta(req)
    );
    res.status(201).json({
      success: true,
      message: "Email verified successfully. Your permanent library enrollment number has been generated.",
      data: user,
    });
  } catch (err) {
    next(err);
  }
}

export async function resendRegistrationOtpHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.resendStudentRegistrationOtp(
      req.body.email,
      getMeta(req)
    );
    res.status(200).json({
      success: true,
      message: "A new verification OTP has been sent to your college email address.",
      data: result,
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
      message: "If an account exists with that email, a 6-digit password reset OTP has been sent.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordHandler(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.resetPassword(req.body, getMeta(req));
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

export async function registerStaffHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.initiateStaffRegistration(req.body, getMeta(req));
    res.status(200).json({
      success: true,
      message: "A 6-digit verification OTP has been sent to your email address.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyStaffOtpHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.verifyStaffRegistrationOtp(
      req.body.email,
      req.body.otp,
      req.body.role,
      getMeta(req)
    );
    const approver = req.body.role === "ADMIN" ? "a Super Admin" : "an Admin or Super Admin";
    res.status(201).json({
      success: true,
      message: `Email verified. Your account is pending approval by ${approver}.`,
      data: user,
    });
  } catch (err) {
    next(err);
  }
}

export async function resendStaffOtpHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.resendStaffRegistrationOtp(
      req.body.email,
      req.body.role,
      getMeta(req)
    );
    res.status(200).json({
      success: true,
      message: "A new verification OTP has been sent to your email address.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
