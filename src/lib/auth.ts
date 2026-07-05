import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET || "ismun-secret-key-change-in-production-2024";

export interface TokenPayload {
  userId: number;
  username: string;
  role: string;
  committee: string | null;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function createToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "24h" });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

/**
 * Extracts token from multiple sources:
 * 1. URL search params (?token=...)
 * 2. Authorization header
 * 3. Cookie header (manually parsed)
 */
export function getUser(req: NextRequest): TokenPayload | null {
  // 1. Try URL search params (most reliable for file uploads)
  const tokenParam = req.nextUrl.searchParams.get("token");
  if (tokenParam) {
    const payload = verifyToken(tokenParam);
    if (payload) return payload;
  }

  // 2. Try Authorization header
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const payload = verifyToken(auth.slice(7));
    if (payload) return payload;
  }

  // 3. Try cookie header (manual parse)
  const cookieHeader = req.headers.get("cookie") || "";
  if (cookieHeader) {
    const cookies = Object.fromEntries(
      cookieHeader.split(";").map((c) => {
        const [key, ...rest] = c.trim().split("=");
        return [key, rest.join("=")];
      })
    );
    if (cookies["ismun_token"]) {
      const payload = verifyToken(cookies["ismun_token"]);
      if (payload) return payload;
    }
  }

  return null;
}
