import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates, committees } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { sql } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allCommittees = await db.select().from(committees);

    // Overall stats
    const totalResult = await db.select({ count: sql<number>`count(*)::int` }).from(delegates);
    const total = totalResult[0]?.count || 0;

    const acceptedResult = await db.select({ count: sql<number>`count(*)::int` }).from(delegates).where(sql`${delegates.currentStatus} = 'accepted'`);
    const accepted = acceptedResult[0]?.count || 0;

    const pendingResult = await db.select({ count: sql<number>`count(*)::int` }).from(delegates).where(sql`${delegates.currentStatus} = 'pending'`);
    const pending = pendingResult[0]?.count || 0;

    const rejectedResult = await db.select({ count: sql<number>`count(*)::int` }).from(delegates).where(sql`${delegates.currentStatus} = 'unallocated'`);
    const unallocated = rejectedResult[0]?.count || 0;

    // Per-committee stats — use ILIKE for fuzzy matching
    const committeeStats = [];
    for (const c of allCommittees) {
      const likePattern = `%${c.name}%`;

      const cAccepted = await db.select({ count: sql<number>`count(*)::int` }).from(delegates)
        .where(sql`${delegates.currentCommittee} ILIKE ${likePattern} AND ${delegates.currentStatus} = 'accepted'`);
      const cPending = await db.select({ count: sql<number>`count(*)::int` }).from(delegates)
        .where(sql`${delegates.currentCommittee} ILIKE ${likePattern} AND ${delegates.currentStatus} = 'pending'`);
      const cPref1 = await db.select({ count: sql<number>`count(*)::int` }).from(delegates)
        .where(sql`${delegates.currentCommittee} ILIKE ${likePattern} AND ${delegates.currentStatus} = 'pending' AND ${delegates.currentPreferenceLevel} = 1`);
      const cPref2 = await db.select({ count: sql<number>`count(*)::int` }).from(delegates)
        .where(sql`${delegates.currentCommittee} ILIKE ${likePattern} AND ${delegates.currentStatus} = 'pending' AND ${delegates.currentPreferenceLevel} = 2`);
      const cPref3 = await db.select({ count: sql<number>`count(*)::int` }).from(delegates)
        .where(sql`${delegates.currentCommittee} ILIKE ${likePattern} AND ${delegates.currentStatus} = 'pending' AND ${delegates.currentPreferenceLevel} = 3`);

      committeeStats.push({
        name: c.name,
        quota: c.quota,
        accepted: cAccepted[0]?.count || 0,
        pending: cPending[0]?.count || 0,
        pref1: cPref1[0]?.count || 0,
        pref2: cPref2[0]?.count || 0,
        pref3: cPref3[0]?.count || 0,
      });
    }

    return NextResponse.json({
      total,
      accepted,
      pending,
      unallocated,
      committees: committeeStats,
    });
  } catch (error) {
    console.error("Stats error:", error);
    return NextResponse.json({ error: "Failed to fetch stats" }, { status: 500 });
  }
}
