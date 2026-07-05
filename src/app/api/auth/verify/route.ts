import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = getUser(req);
  
  return NextResponse.json({
    user: user ? { username: user.username, role: user.role, committee: user.committee } : null,
    valid: !!user,
  });
}
