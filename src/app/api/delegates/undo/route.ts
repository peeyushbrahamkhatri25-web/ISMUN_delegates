import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates, activityLog } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { eq, desc } from "drizzle-orm";

export async function POST(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Admin only" }, { status: 401 });
    }

    const { delegateId } = (await req.json()) as { delegateId: number };

    const found = await db.select().from(delegates).where(eq(delegates.id, delegateId)).limit(1);
    if (found.length === 0) {
      return NextResponse.json({ error: "Delegate not found" }, { status: 404 });
    }

    const delegate = found[0];

    // Get last action for this delegate
    const lastActions = await db.select().from(activityLog)
      .where(eq(activityLog.delegateId, delegateId))
      .orderBy(desc(activityLog.createdAt))
      .limit(1);

    if (lastActions.length === 0) {
      return NextResponse.json({ error: "No actions to undo" }, { status: 400 });
    }

    const lastAction = lastActions[0];

    if (lastAction.action === "accepted") {
      // Undo acceptance - return to pending
      await db.update(delegates).set({
        currentStatus: "pending",
        accepted: false,
        locked: false,
        selectedCommittee: null,
        updatedAt: new Date(),
      }).where(eq(delegates.id, delegateId));
    } else if (lastAction.action === "rejected") {
      // Undo rejection - return to from committee
      const rejectedList = (delegate.rejectedCommittees as string[] | null) || [];
      const fromCommittee = lastAction.fromCommittee;
      const newRejected = rejectedList.filter((c) => c !== fromCommittee);

      // Figure out old preference level
      let oldLevel = 1;
      if (fromCommittee === delegate.preference2) oldLevel = 2;
      if (fromCommittee === delegate.preference3) oldLevel = 3;

      await db.update(delegates).set({
        currentCommittee: fromCommittee,
        currentPreferenceLevel: oldLevel,
        currentStatus: "pending",
        rejectedCommittees: newRejected,
        updatedAt: new Date(),
      }).where(eq(delegates.id, delegateId));
    }

    await db.insert(activityLog).values({
      delegateId,
      delegateName: delegate.name,
      action: "undone",
      fromCommittee: delegate.currentCommittee,
      toCommittee: lastAction.fromCommittee,
      performedBy: user.username,
      details: `Undo: ${lastAction.action} was reversed`,
    });

    return NextResponse.json({ message: "Action undone" });
  } catch (error) {
    console.error("Undo error:", error);
    return NextResponse.json({ error: "Undo failed" }, { status: 500 });
  }
}
