import { Router } from "express";
import {
  registerStudentSchema,
  verifyRegistrationOtpSchema,
  resendRegistrationOtpSchema,
  loginSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from "@bpcit-clms/shared";
import { validateBody } from "../middleware/validate";
import { authRateLimiter } from "../middleware/rateLimiter";
import { authenticate } from "../middleware/auth";
import * as authController from "../controllers/auth.controller";

export const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  validateBody(registerStudentSchema),
  authController.registerStudentHandler
);

authRouter.post(
  "/register/verify-otp",
  authRateLimiter,
  validateBody(verifyRegistrationOtpSchema),
  authController.verifyRegistrationOtpHandler
);

authRouter.post(
  "/register/resend-otp",
  authRateLimiter,
  validateBody(resendRegistrationOtpSchema),
  authController.resendRegistrationOtpHandler
);

authRouter.post(
  "/login",
  authRateLimiter,
  validateBody(loginSchema),
  authController.loginHandler
);

authRouter.post(
  "/refresh",
  validateBody(refreshTokenSchema),
  authController.refreshHandler
);

authRouter.post(
  "/logout",
  validateBody(refreshTokenSchema),
  authController.logoutHandler
);

authRouter.post(
  "/forgot-password",
  authRateLimiter,
  validateBody(forgotPasswordSchema),
  authController.forgotPasswordHandler
);

authRouter.post(
  "/reset-password",
  authRateLimiter,
  validateBody(resetPasswordSchema),
  authController.resetPasswordHandler
);

authRouter.post(
  "/change-password",
  authenticate,
  validateBody(changePasswordSchema),
  authController.changePasswordHandler
);

authRouter.get("/me", authenticate, authController.getMeHandler);
