import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { committees } from "@/db/schema";
import { getUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await db.select().from(committees);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Committees error:", error);
    return NextResponse.json({ error: "Failed to fetch committees" }, { status: 500 });
  }
}
