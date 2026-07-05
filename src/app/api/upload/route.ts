import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { delegates, activityLog, committees } from "@/db/schema";
import { getUser } from "@/lib/auth";
import type { QuestionResponse } from "@/db/schema";
import * as XLSX from "xlsx";

// Fuzzy column matching: strips all non-alphanumeric chars and compares
function findColumn(headers: string[], keywords: string[]): number {
  for (const kw of keywords) {
    const idx = headers.findIndex((h) =>
      h.toLowerCase().replace(/[^a-z0-9]/g, "").includes(kw.toLowerCase().replace(/[^a-z0-9]/g, ""))
    );
    if (idx >= 0) return idx;
  }
  return -1;
}

// Detect which committee a question column belongs to based on the column header
function detectCommitteeFromHeader(header: string, committeeNames: string[]): string | null {
  const normalized = header.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const name of committeeNames) {
    const normalizedCommittee = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normalized.includes(normalizedCommittee)) {
      return name;
    }
  }
  return null;
}

/**
 * Normalize a committee preference value to match the DB committee name.
 * e.g. "UNSC (United Nations Security Council)" → "UNSC"
 * e.g. "IPL (Indian Premier League)" → "IPL"
 * e.g. "OPEC+" → "OPEC+"
 * Uses fuzzy matching: if the DB committee name appears at the start of the value, it's a match.
 */
function normalizeCommittee(value: string | null, committeeNames: string[]): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  
  // 1. Exact match first
  if (committeeNames.includes(trimmed)) return trimmed;
  
  // 2. Case-insensitive exact match
  const caseMatch = committeeNames.find(c => c.toLowerCase() === trimmed.toLowerCase());
  if (caseMatch) return caseMatch;
  
  // 3. Fuzzy: check if any DB committee name appears at the START of the value
  // e.g. "UNSC (United Nations Security Council)" starts with "UNSC"
  const normalizedValue = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const name of committeeNames) {
    const normalizedCommittee = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normalizedValue.startsWith(normalizedCommittee)) {
      return name;
    }
  }
  
  // 4. Fuzzy: check if the DB committee name is contained in the value
  for (const name of committeeNames) {
    const normalizedCommittee = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normalizedValue.includes(normalizedCommittee)) {
      return name;
    }
  }
  
  // No match found — return original value (will become unallocated)
  return trimmed;
}

export async function POST(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized - Please login again" }, { status: 401 });
    }
    if (user.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized - Admin access required" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });

    if (rawData.length < 2) {
      return NextResponse.json({ error: "File is empty or has no data rows" }, { status: 400 });
    }

    const headers = (rawData[0] as string[]).map((h) => String(h || "").trim());

    // Load committee names from DB for normalization and question detection
    const allCommittees = await db.select().from(committees);
    const committeeNames = allCommittees.map((c) => c.name);

    // ---- Map core columns ----
    const nameIdx = findColumn(headers, [
      "fullname", "name", "delegatename", "participantname", "applicantname"
    ]);
    const emailIdx = findColumn(headers, [
      "email", "emailaddress", "emailid"
    ]);
    const phoneIdx = findColumn(headers, [
      "phone", "phonenumber", "mobile", "contactnumber", "contact", "mobilenumber"
    ]);
    const schoolIdx = findColumn(headers, [
      "school", "schoolname", "institution", "college", "schoolname1"
    ]);
    const gradeIdx = findColumn(headers, [
      "grade", "class", "year", "standard"
    ]);
    const cityIdx = findColumn(headers, [
      "city", "location", "place"
    ]);
    const expIdx = findColumn(headers, [
      "experience", "munexperience", "priorexperience", "modelexperience"
    ]);
    const foodIdx = findColumn(headers, [
      "foodpreference", "foodpref", "food", "dietary", "dietarypreference",
      "mealpreference", "vegetarian", "vegnonveg", "foodchoice"
    ]);
    const pref1Idx = findColumn(headers, [
      "preference1", "committeepreference1", "firstpreference",
      "1stpreference", "committee1", "firstchoice", "choice1"
    ]);
    const pref2Idx = findColumn(headers, [
      "preference2", "committeepreference2", "secondpreference",
      "2ndpreference", "committee2", "secondchoice", "choice2"
    ]);
    const pref3Idx = findColumn(headers, [
      "preference3", "committeepreference3", "thirdpreference",
      "3rdpreference", "committee3", "thirdchoice", "choice3"
    ]);
    const timestampIdx = findColumn(headers, [
      "timestamp", "submissiontime", "date", "submitteddate"
    ]);

    if (nameIdx < 0) {
      return NextResponse.json({ error: "Could not detect a 'Name' column. Please ensure your Excel has a column with 'Name' in the header." }, { status: 400 });
    }

    // ---- Detect question/answer columns ----
    const mappedIndices = new Set([
      nameIdx, emailIdx, phoneIdx, schoolIdx, gradeIdx, cityIdx, expIdx,
      foodIdx, pref1Idx, pref2Idx, pref3Idx, timestampIdx
    ].filter((i) => i >= 0));

    const questionKeywords = [
      "answer", "response", "question", "why", "what", "how", "explain",
      "describe", "justify", "elaborate", "statement", "stance", "position",
      "opinion", "view", "comment", "write", "essay", "shortanswer",
      "paragraph", "reason", "motivation", "interest", "qualify"
    ];

    const questionColumns: { index: number; header: string; committee: string | null }[] = [];

    for (let i = 0; i < headers.length; i++) {
      if (mappedIndices.has(i)) continue;
      const header = headers[i];
      const normalized = header.toLowerCase().replace(/[^a-z0-9]/g, "");
      const isQuestion = questionKeywords.some((kw) => normalized.includes(kw));
      if (isQuestion) {
        const detectedCommittee = detectCommitteeFromHeader(header, committeeNames);
        questionColumns.push({ index: i, header, committee: detectedCommittee });
      }
    }

    // ---- Parse rows ----
    const rows = rawData.slice(1);
    let imported = 0;
    let skipped = 0;
    const normalizationLog: string[] = [];

    for (const row of rows) {
      const r = row as string[];
      const name = r[nameIdx] ? String(r[nameIdx]).trim() : "";
      if (!name) { skipped++; continue; }

      // Normalize committee preferences to match DB names
      const rawPref1 = pref1Idx >= 0 && r[pref1Idx] ? String(r[pref1Idx]).trim() : null;
      const rawPref2 = pref2Idx >= 0 && r[pref2Idx] ? String(r[pref2Idx]).trim() : null;
      const rawPref3 = pref3Idx >= 0 && r[pref3Idx] ? String(r[pref3Idx]).trim() : null;

      const pref1 = normalizeCommittee(rawPref1, committeeNames);
      const pref2 = normalizeCommittee(rawPref2, committeeNames);
      const pref3 = normalizeCommittee(rawPref3, committeeNames);

      // Log normalizations
      if (rawPref1 && rawPref1 !== pref1) normalizationLog.push(`"${rawPref1}" → "${pref1}"`);
      if (rawPref2 && rawPref2 !== pref2) normalizationLog.push(`"${rawPref2}" → "${pref2}"`);
      if (rawPref3 && rawPref3 !== pref3) normalizationLog.push(`"${rawPref3}" → "${pref3}"`);

      let submissionTime: Date | null = null;
      if (timestampIdx >= 0 && r[timestampIdx]) {
        const parsed = new Date(String(r[timestampIdx]));
        if (!isNaN(parsed.getTime())) submissionTime = parsed;
      }

      // Build responses array
      const responses: QuestionResponse[] = [];
      for (const qc of questionColumns) {
        const answer = r[qc.index] ? String(r[qc.index]).trim() : "";
        if (answer) {
          responses.push({
            question: qc.header,
            answer,
            committee: qc.committee || undefined,
          });
        }
      }

      const inserted = await db.insert(delegates).values({
        name,
        email: emailIdx >= 0 && r[emailIdx] ? String(r[emailIdx]).trim() : null,
        phone: phoneIdx >= 0 && r[phoneIdx] ? String(r[phoneIdx]).trim() : null,
        school: schoolIdx >= 0 && r[schoolIdx] ? String(r[schoolIdx]).trim() : null,
        grade: gradeIdx >= 0 && r[gradeIdx] ? String(r[gradeIdx]).trim() : null,
        city: cityIdx >= 0 && r[cityIdx] ? String(r[cityIdx]).trim() : null,
        experience: expIdx >= 0 && r[expIdx] ? String(r[expIdx]).trim() : null,
        foodPreference: foodIdx >= 0 && r[foodIdx] ? String(r[foodIdx]).trim() : null,
        preference1: pref1,
        preference2: pref2,
        preference3: pref3,
        responses: responses.length > 0 ? responses : [],
        answer1: responses.length > 0 ? responses[0].answer : null,
        answer2: responses.length > 1 ? responses[1].answer : null,
        currentCommittee: pref1,
        currentPreferenceLevel: 1,
        currentStatus: pref1 ? "pending" : "unallocated",
        rejectedCommittees: [],
        submissionTime,
      }).returning();

      if (inserted[0] && pref1) {
        await db.insert(activityLog).values({
          delegateId: inserted[0].id,
          delegateName: name,
          action: "imported",
          toCommittee: pref1,
          performedBy: user.username,
          details: `Imported → ${pref1} (1st pref). ${responses.length} responses.`,
        });
      }

      imported++;
    }

    // Build detected columns summary
    const detectedColumns: Record<string, string> = {};
    if (nameIdx >= 0) detectedColumns["Name"] = headers[nameIdx];
    if (emailIdx >= 0) detectedColumns["Email"] = headers[emailIdx];
    if (phoneIdx >= 0) detectedColumns["Phone"] = headers[phoneIdx];
    if (schoolIdx >= 0) detectedColumns["School"] = headers[schoolIdx];
    if (gradeIdx >= 0) detectedColumns["Grade"] = headers[gradeIdx];
    if (cityIdx >= 0) detectedColumns["City"] = headers[cityIdx];
    if (expIdx >= 0) detectedColumns["Experience"] = headers[expIdx];
    if (foodIdx >= 0) detectedColumns["Food Preference"] = headers[foodIdx];
    if (pref1Idx >= 0) detectedColumns["Preference 1"] = headers[pref1Idx];
    if (pref2Idx >= 0) detectedColumns["Preference 2"] = headers[pref2Idx];
    if (pref3Idx >= 0) detectedColumns["Preference 3"] = headers[pref3Idx];
    for (const qc of questionColumns) {
      detectedColumns[`Q: "${qc.header}"`] = qc.committee ? `→ ${qc.committee}` : "(general)";
    }

    return NextResponse.json({
      message: `Successfully imported ${imported} delegates (${skipped} empty rows skipped, ${questionColumns.length} question columns detected)`,
      count: imported,
      skipped,
      questionColumnsDetected: questionColumns.length,
      detectedColumns,
      normalizationLog: normalizationLog.length > 0 ? normalizationLog : undefined,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Upload failed: " + (error instanceof Error ? error.message : "Unknown error") }, { status: 500 });
  }
}
