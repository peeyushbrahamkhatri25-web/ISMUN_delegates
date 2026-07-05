import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { activityLog } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { sql, desc } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const committee = url.searchParams.get("committee");
    const limitParam = url.searchParams.get("limit") || "100";
    const limit = Math.min(parseInt(limitParam), 500);

    let query;
    if (user.role === "committee") {
      query = db.select().from(activityLog)
        .where(sql`${activityLog.fromCommittee} = ${user.committee} OR ${activityLog.toCommittee} = ${user.committee}`)
        .orderBy(desc(activityLog.createdAt))
        .limit(limit);
    } else if (committee) {
      query = db.select().from(activityLog)
        .where(sql`${activityLog.fromCommittee} = ${committee} OR ${activityLog.toCommittee} = ${committee}`)
        .orderBy(desc(activityLog.createdAt))
        .limit(limit);
    } else {
      query = db.select().from(activityLog)
        .orderBy(desc(activityLog.createdAt))
        .limit(limit);
    }

    const result = await query;
    return NextResponse.json(result);
  } catch (error) {
    console.error("Activity error:", error);
    return NextResponse.json({ error: "Failed to fetch activity" }, { status: 500 });
  }
}
