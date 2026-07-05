import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates, activityLog } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { eq, inArray } from "drizzle-orm";

export async function POST(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { ids, action } = (await req.json()) as { ids: number[]; action: string };

    if (!ids || ids.length === 0) {
      return NextResponse.json({ error: "No delegates selected" }, { status: 400 });
    }

    const found = await db.select().from(delegates).where(inArray(delegates.id, ids));
    let processed = 0;

    for (const delegate of found) {
      if (user.role === "committee" && delegate.currentCommittee !== user.committee) continue;

      if (action === "accept") {
        await db.update(delegates).set({
          currentStatus: "accepted",
          accepted: true,
          locked: true,
          selectedCommittee: delegate.currentCommittee,
          updatedAt: new Date(),
        }).where(eq(delegates.id, delegate.id));

        await db.insert(activityLog).values({
          delegateId: delegate.id,
          delegateName: delegate.name,
          action: "accepted",
          fromCommittee: delegate.currentCommittee,
          performedBy: user.username,
          details: `Bulk accepted by ${delegate.currentCommittee}`,
        });
        processed++;
      } else if (action === "reject") {
        const rejectedList = (delegate.rejectedCommittees as string[] | null) || [];
        const newRejected = [...rejectedList, delegate.currentCommittee!];
        const currentLevel = delegate.currentPreferenceLevel || 1;
        let nextCommittee: string | null = null;
        let nextLevel = currentLevel;

        if (currentLevel === 1 && delegate.preference2) {
          nextCommittee = delegate.preference2;
          nextLevel = 2;
        } else if (currentLevel === 2 && delegate.preference3) {
          nextCommittee = delegate.preference3;
          nextLevel = 3;
        }

        if (nextCommittee) {
          await db.update(delegates).set({
            currentCommittee: nextCommittee,
            currentPreferenceLevel: nextLevel,
            currentStatus: "pending",
            rejectedCommittees: newRejected,
            updatedAt: new Date(),
          }).where(eq(delegates.id, delegate.id));

          await db.insert(activityLog).values({
            delegateId: delegate.id,
            delegateName: delegate.name,
            action: "rejected",
            fromCommittee: delegate.currentCommittee,
            toCommittee: nextCommittee,
            performedBy: user.username,
            details: `Bulk rejected, moved to ${nextCommittee}`,
          });
        } else {
          await db.update(delegates).set({
            currentStatus: "unallocated",
            currentCommittee: null,
            rejectedCommittees: newRejected,
            updatedAt: new Date(),
          }).where(eq(delegates.id, delegate.id));

          await db.insert(activityLog).values({
            delegateId: delegate.id,
            delegateName: delegate.name,
            action: "rejected",
            fromCommittee: delegate.currentCommittee,
            performedBy: user.username,
            details: `Bulk rejected, now unallocated`,
          });
        }
        processed++;
      }
    }

    return NextResponse.json({ message: `Processed ${processed} delegates`, count: processed });
  } catch (error) {
    console.error("Bulk action error:", error);
    return NextResponse.json({ error: "Bulk action failed" }, { status: 500 });
  }
}
