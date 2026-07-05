import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { eq, and, sql, ilike, or } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = req.nextUrl;
    const committee = url.searchParams.get("committee");
    const status = url.searchParams.get("status");
    const prefLevel = url.searchParams.get("prefLevel");
    const search = url.searchParams.get("search");
    const grade = url.searchParams.get("grade");
    const school = url.searchParams.get("school");
    const experience = url.searchParams.get("experience");
    const sortBy = url.searchParams.get("sortBy") || "name_asc";
    const all = url.searchParams.get("all");

    const conditions = [];

    // Committee-level users: fuzzy match so "UNSC (United Nations...)" still shows under UNSC
    if (user.role === "committee") {
      conditions.push(sql`${delegates.currentCommittee} ILIKE ${`%${user.committee}%`}`);
    } else if (committee && !all) {
      conditions.push(sql`${delegates.currentCommittee} ILIKE ${`%${committee}%`}`);
    }

    if (status) {
      conditions.push(eq(delegates.currentStatus, status));
    }

    if (prefLevel) {
      conditions.push(eq(delegates.currentPreferenceLevel, parseInt(prefLevel)));
    }

    if (search) {
      conditions.push(
        or(
          ilike(delegates.name, `%${search}%`),
          ilike(delegates.email, `%${search}%`),
          ilike(delegates.school, `%${search}%`),
          ilike(delegates.phone, `%${search}%`)
        )!
      );
    }

    if (grade) {
      conditions.push(ilike(delegates.grade, `%${grade}%`));
    }

    if (school) {
      conditions.push(ilike(delegates.school, `%${school}%`));
    }

    if (experience) {
      conditions.push(ilike(delegates.experience, `%${experience}%`));
    }

    let orderExpr;
    switch (sortBy) {
      case "name_asc": orderExpr = sql`${delegates.name} ASC`; break;
      case "name_desc": orderExpr = sql`${delegates.name} DESC`; break;
      case "school": orderExpr = sql`${delegates.school} ASC NULLS LAST`; break;
      case "grade": orderExpr = sql`${delegates.grade} ASC NULLS LAST`; break;
      case "experience": orderExpr = sql`${delegates.experience} ASC NULLS LAST`; break;
      case "time": orderExpr = sql`${delegates.submissionTime} ASC NULLS LAST`; break;
      default: orderExpr = sql`${delegates.name} ASC`;
    }

    const query = conditions.length > 0
      ? db.select().from(delegates).where(and(...conditions)).orderBy(orderExpr)
      : db.select().from(delegates).orderBy(orderExpr);

    const result = await query;
    return NextResponse.json(result);
  } catch (error) {
    console.error("Delegates fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch delegates" }, { status: 500 });
  }
}
