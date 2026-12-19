import { Request, Response, NextFunction } from "express";
import { AccountStatus, RoleName } from "@prisma/client";
import { prisma } from "../config/prisma";
import { verifyAccessToken } from "../utils/jwt";
import { ApiError } from "../utils/apiError";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: RoleName;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw ApiError.unauthorized("Missing or invalid Authorization header");
    }

    const token = authHeader.slice(7).trim();
    const decoded = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user || user.deletedAt) {
      throw ApiError.unauthorized("Account no longer exists");
    }

    if (user.status !== AccountStatus.ACTIVE) {
      throw ApiError.forbidden(`Account is ${user.status.toLowerCase().replace("_", " ")}`);
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role.name,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
    };

    next();
  } catch (err) {
    if (err instanceof ApiError) {
      next(err);
      return;
    }
    next(ApiError.unauthorized("Invalid or expired access token"));
  }
}

export function authorizeRoles(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(ApiError.forbidden("Your role does not have access to this resource"));
      return;
    }
    next();
  };
}

export function authorizePermissions(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }
    if (req.user.role === RoleName.SUPER_ADMIN) {
      next();
      return;
    }
    const hasAll = requiredPermissions.every((perm) =>
      req.user!.permissions.includes(perm)
    );
    if (!hasAll) {
      next(ApiError.forbidden("Missing required permission"));
      return;
    }
    next();
  };
}
