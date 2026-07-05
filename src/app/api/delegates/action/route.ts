import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates, activityLog } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { delegateId, action, rating, notes } = body as {
      delegateId: number;
      action: string;
      rating?: number;
      notes?: string;
    };

    const found = await db.select().from(delegates).where(eq(delegates.id, delegateId)).limit(1);
    if (found.length === 0) {
      return NextResponse.json({ error: "Delegate not found" }, { status: 404 });
    }

    const delegate = found[0];

    // Committee users can only act on their committee's delegates (fuzzy match)
    if (user.role === "committee" && delegate.currentCommittee && !delegate.currentCommittee.includes(user.committee!)) {
      return NextResponse.json({ error: "Not authorized for this delegate" }, { status: 403 });
    }

    if (action === "accept") {
      await db.update(delegates).set({
        currentStatus: "accepted",
        accepted: true,
        locked: true,
        selectedCommittee: delegate.currentCommittee,
        updatedAt: new Date(),
      }).where(eq(delegates.id, delegateId));

      await db.insert(activityLog).values({
        delegateId,
        delegateName: delegate.name,
        action: "accepted",
        fromCommittee: delegate.currentCommittee,
        performedBy: user.username,
        details: `Accepted by ${delegate.currentCommittee} (Preference ${delegate.currentPreferenceLevel})`,
      });

      return NextResponse.json({ message: "Delegate accepted", status: "accepted" });
    }

    if (action === "reject") {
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

      const fromCommittee = delegate.currentCommittee;

      if (nextCommittee) {
        await db.update(delegates).set({
          currentCommittee: nextCommittee,
          currentPreferenceLevel: nextLevel,
          currentStatus: "pending",
          rejectedCommittees: newRejected,
          updatedAt: new Date(),
        }).where(eq(delegates.id, delegateId));

        await db.insert(activityLog).values({
          delegateId,
          delegateName: delegate.name,
          action: "rejected",
          fromCommittee,
          toCommittee: nextCommittee,
          performedBy: user.username,
          details: `Rejected by ${fromCommittee}, moved to ${nextCommittee} (Preference ${nextLevel})`,
        });

        return NextResponse.json({
          message: `Delegate moved to ${nextCommittee}`,
          status: "moved",
          movedTo: nextCommittee,
        });
      } else {
        await db.update(delegates).set({
          currentStatus: "unallocated",
          currentCommittee: null,
          rejectedCommittees: newRejected,
          updatedAt: new Date(),
        }).where(eq(delegates.id, delegateId));

        await db.insert(activityLog).values({
          delegateId,
          delegateName: delegate.name,
          action: "rejected",
          fromCommittee,
          performedBy: user.username,
          details: `Rejected by ${fromCommittee}, no more preferences. Now unallocated.`,
        });

        return NextResponse.json({ message: "Delegate is now unallocated", status: "unallocated" });
      }
    }

    if (action === "rate" && rating !== undefined) {
      await db.update(delegates).set({ rating, updatedAt: new Date() }).where(eq(delegates.id, delegateId));
      return NextResponse.json({ message: "Rating saved" });
    }

    if (action === "note" && notes !== undefined) {
      await db.update(delegates).set({ notes, updatedAt: new Date() }).where(eq(delegates.id, delegateId));
      return NextResponse.json({ message: "Note saved" });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Action error:", error);
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
