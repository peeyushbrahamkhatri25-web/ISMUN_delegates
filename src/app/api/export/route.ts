import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { eq, sql } from "drizzle-orm";
import * as XLSX from "xlsx";
import type { QuestionResponse } from "@/db/schema";

export async function GET(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const committee = url.searchParams.get("committee");

    const conditions = [];
    if (user.role === "committee") {
      conditions.push(eq(delegates.currentCommittee, user.committee!));
    } else if (committee) {
      conditions.push(eq(delegates.currentCommittee, committee));
    }
    if (status) {
      conditions.push(eq(delegates.currentStatus, status));
    }

    let result;
    if (conditions.length > 0) {
      const where = conditions.length === 1 ? conditions[0] : sql`${conditions[0]} AND ${conditions[1]}`;
      result = await db.select().from(delegates).where(where);
    } else {
      result = await db.select().from(delegates);
    }

    // Collect all unique question headers for export columns
    const allQuestions = new Set<string>();
    for (const d of result) {
      if (d.responses) {
        for (const r of d.responses as QuestionResponse[]) {
          allQuestions.add(r.question);
        }
      }
    }

    const questionList = Array.from(allQuestions);

    const data = result.map((d) => {
      const row: Record<string, string | number | null> = {
        Name: d.name,
        Email: d.email,
        Phone: d.phone,
        School: d.school,
        Grade: d.grade,
        City: d.city,
        Experience: d.experience,
        "Food Preference": d.foodPreference,
        "Preference 1": d.preference1,
        "Preference 2": d.preference2,
        "Preference 3": d.preference3,
        "Current Committee": d.currentCommittee,
        "Preference Level": d.currentPreferenceLevel,
        Status: d.currentStatus,
        "Selected Committee": d.selectedCommittee,
        Rating: d.rating,
      };
      // Add question columns
      const responses = (d.responses as QuestionResponse[] | null) || [];
      for (const q of questionList) {
        const found = responses.find((r) => r.question === q);
        row[q] = found?.answer || "";
      }
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Delegates");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="delegates_${status || "all"}.xlsx"`,
      },
    });
  } catch (error) {
    console.error("Export error:", error);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
