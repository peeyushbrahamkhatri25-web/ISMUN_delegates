import { NextResponse } from "next/server";
import { db } from "@/db";
import { users, committees } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { eq, sql } from "drizzle-orm";

const COMMITTEES = [
  "UNHRC", "UNSC", "UNGA", "ECOSOC", "UNODC",
  "OPEC+", "CCC", "JCC", "AIPPM", "IPL",
];

export async function POST() {
  try {
    // Clear old data
    await db.delete(users).where(sql`1=1`);
    await db.delete(committees).where(sql`1=1`);

    // Create admin (username: admin, password: admin)
    await db.insert(users).values({
      username: "admin",
      passwordHash: hashPassword("admin"),
      role: "admin",
      committee: null,
    });

    // Create committees and EB accounts
    // Both username and password are the committee name
    for (const name of COMMITTEES) {
      await db.insert(committees).values({ name, quota: 50 });

      await db.insert(users).values({
        username: name,
        passwordHash: hashPassword(name),
        role: "committee",
        committee: name,
      });
    }

    return NextResponse.json({ 
      message: "Seeded successfully",
      admin: { username: "admin", password: "admin" },
      committees: COMMITTEES.map(c => ({ username: c, password: c })),
    });
  } catch (error) {
    console.error("Seed error:", error);
    return NextResponse.json({ error: "Seed failed" }, { status: 500 });
  }
}
