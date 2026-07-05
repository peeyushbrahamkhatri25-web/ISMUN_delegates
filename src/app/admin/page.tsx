"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiUpload, apiDownload } from "@/lib/api";
import type { User, Stats, ActivityEntry, Delegate } from "@/lib/types";

export default function AdminDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [tab, setTab] = useState<"overview" | "upload" | "activity" | "delegates" | "unallocated">("overview");
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");
  const [delegates, setDelegates] = useState<Delegate[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [notification, setNotification] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const userData = localStorage.getItem("ismun_user");
    if (!userData) { router.push("/"); return; }
    const u = JSON.parse(userData) as User;
    if (u.role !== "admin") { router.push("/committee"); return; }
    setUser(u);
    // Ensure cookie is set from localStorage token
    const token = localStorage.getItem("ismun_token");
    if (token) {
      document.cookie = `ismun_token=${token}; path=/; max-age=${60*60*24}; samesite=lax`;
    }
  }, [router]);

  const loadStats = useCallback(async () => {
    try {
      const s = await apiGet<Stats>("/api/stats");
      setStats(s);
    } catch { /* ignore */ }
  }, []);

  const loadActivity = useCallback(async () => {
    try {
      const a = await apiGet<ActivityEntry[]>("/api/activity?limit=200");
      setActivity(a);
    } catch { /* ignore */ }
  }, []);

  const loadDelegates = useCallback(async (status?: string) => {
    try {
      const params = new URLSearchParams({ all: "1" });
      if (status) params.set("status", status);
      if (searchTerm) params.set("search", searchTerm);
      const d = await apiGet<Delegate[]>(`/api/delegates?${params}`);
      setDelegates(d);
    } catch { /* ignore */ }
  }, [searchTerm]);

  useEffect(() => {
    if (!user) return;
    loadStats();
    loadActivity();
    const interval = setInterval(() => { loadStats(); loadActivity(); }, 10000);
    return () => clearInterval(interval);
  }, [user, loadStats, loadActivity]);

  useEffect(() => {
    if (tab === "delegates") loadDelegates();
    else if (tab === "unallocated") loadDelegates("unallocated");
  }, [tab, loadDelegates]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const fileInput = fileInputRef.current;
    if (!fileInput?.files?.length) {
      setUploadMsg("Please select a file first");
      return;
    }

    setUploading(true);
    setUploadMsg("Uploading...");

    const formData = new FormData();
    formData.append("file", fileInput.files[0]);

    try {
      const token = localStorage.getItem("ismun_token") || "";
      const res = await fetch(`/api/upload?token=${encodeURIComponent(token)}`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      
      if (!res.ok) {
        setUploadMsg(`Error: ${data.error || "Upload failed"}`);
        return;
      }

      // Show result with detected columns
      let msg = data.message || "Upload complete";
      if (data.detectedColumns) {
        const cols = Object.entries(data.detectedColumns as Record<string, string>);
        if (cols.length > 0) {
          msg += `\n\nDetected columns:\n` + cols.map(([k, v]) => `  • ${k}: "${v}"`).join("\n");
        }
      }
      setUploadMsg(msg);
      setNotification(data.message);
      setTimeout(() => setNotification(""), 4000);
      loadStats();
      fileInput.value = "";
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleUndo = async (delegateId: number) => {
    try {
      const token = localStorage.getItem("ismun_token") || "";
      const res = await fetch(`/api/delegates/undo?token=${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delegateId }),
      });
      const data = await res.json();
      setNotification(data.message || "Action undone");
      setTimeout(() => setNotification(""), 3000);
      loadStats();
      loadActivity();
      if (tab === "delegates") loadDelegates();
      if (tab === "unallocated") loadDelegates("unallocated");
    } catch { /* ignore */ }
  };

  const handleExport = async (status?: string) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    await apiDownload(`/api/export?${params}`);
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch { /* ignore */ }
    localStorage.removeItem("ismun_token");
    localStorage.removeItem("ismun_user");
    document.cookie = "ismun_token=; path=/; max-age=0";
    router.push("/");
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Notification */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white px-6 py-3 rounded-xl shadow-xl text-sm font-medium animate-in">
          {notification}
        </div>
      )}

      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center">
                <span className="text-white text-sm font-bold">IS</span>
              </div>
              <h1 className="text-lg font-bold text-slate-900">ISMUN Admin</h1>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-500">👑 {user.username}</span>
              <button onClick={logout} className="text-sm text-red-600 hover:text-red-700 font-medium">
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Tab Navigation */}
      <nav className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-1 overflow-x-auto py-2">
            {[
              { key: "overview", label: "📊 Overview" },
              { key: "upload", label: "📤 Upload" },
              { key: "delegates", label: "👥 All Delegates" },
              { key: "unallocated", label: "⚠️ Unallocated" },
              { key: "activity", label: "📋 Activity Log" },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key as typeof tab)}
                className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
                  tab === t.key
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {tab === "overview" && stats && (
          <div>
            {/* Overall Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <StatCard label="Total Delegates" value={stats.total} color="blue" />
              <StatCard label="Accepted" value={stats.accepted} color="green" />
              <StatCard label="Pending" value={stats.pending} color="yellow" />
              <StatCard label="Unallocated" value={stats.unallocated} color="red" />
            </div>

            {/* Committee Grid */}
            <h2 className="text-lg font-bold text-slate-900 mb-4">Committee Breakdown</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
              {stats.committees.map((c) => (
                <div key={c.name} className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-md transition">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-slate-900">{c.name}</h3>
                    <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-full">
                      Quota: {c.quota}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-sm mb-3">
                    <div className="bg-green-50 rounded-lg py-2">
                      <div className="font-bold text-green-700">{c.accepted}</div>
                      <div className="text-xs text-green-600">Accepted</div>
                    </div>
                    <div className="bg-yellow-50 rounded-lg py-2">
                      <div className="font-bold text-yellow-700">{c.pending}</div>
                      <div className="text-xs text-yellow-600">Pending</div>
                    </div>
                    <div className="bg-blue-50 rounded-lg py-2">
                      <div className="font-bold text-blue-700">{c.accepted + c.pending}</div>
                      <div className="text-xs text-blue-600">Total</div>
                    </div>
                  </div>
                  {/* Preference breakdown */}
                  <div className="flex gap-2 text-xs">
                    <span className="bg-indigo-50 text-indigo-700 px-2 py-1 rounded">P1: {c.pref1}</span>
                    <span className="bg-purple-50 text-purple-700 px-2 py-1 rounded">P2: {c.pref2}</span>
                    <span className="bg-pink-50 text-pink-700 px-2 py-1 rounded">P3: {c.pref3}</span>
                  </div>
                  {/* Progress */}
                  {c.quota && c.quota > 0 && (
                    <div className="mt-3">
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full transition-all"
                          style={{ width: `${Math.min(100, (c.accepted / c.quota) * 100)}%` }}
                        />
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{c.accepted}/{c.quota} seats filled</div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Export buttons */}
            <div className="flex flex-wrap gap-3">
              <button onClick={() => handleExport()} className="px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 transition">
                📥 Export All
              </button>
              <button onClick={() => handleExport("accepted")} className="px-4 py-2 bg-green-50 border border-green-200 rounded-lg text-sm font-medium text-green-700 hover:bg-green-100 transition">
                📥 Export Accepted
              </button>
              <button onClick={() => handleExport("pending")} className="px-4 py-2 bg-yellow-50 border border-yellow-200 rounded-lg text-sm font-medium text-yellow-700 hover:bg-yellow-100 transition">
                📥 Export Pending
              </button>
              <button onClick={() => handleExport("unallocated")} className="px-4 py-2 bg-red-50 border border-red-200 rounded-lg text-sm font-medium text-red-700 hover:bg-red-100 transition">
                📥 Export Unallocated
              </button>
            </div>
          </div>
        )}

        {tab === "upload" && (
          <div className="max-w-xl">
            <div className="bg-white rounded-xl border border-slate-200 p-8">
              <h2 className="text-xl font-bold text-slate-900 mb-2">Import Delegates</h2>
              <p className="text-sm text-slate-500 mb-6">
                Upload an Excel file (.xlsx) with delegate data. The system will auto-detect columns and assign each delegate to their first preference committee.
              </p>

              <form onSubmit={handleUpload} className="space-y-4">
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center hover:border-blue-400 transition">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".xlsx,.xls,.csv"
                    className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
                >
                  {uploading ? "Uploading..." : "Upload & Import"}
                </button>
              </form>

              {uploadMsg && (
                <div className={`mt-4 p-4 rounded-xl text-sm whitespace-pre-wrap ${
                  uploadMsg.includes("Success") ? "bg-green-50 text-green-700 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"
                }`}>
                  {uploadMsg}
                </div>
              )}

              <div className="mt-6 bg-slate-50 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Auto-Detected Columns</h3>
                <p className="text-xs text-slate-500 leading-relaxed mb-3">
                  The system fuzzy-matches column names from your Excel. Here's what it looks for:
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <span className="font-semibold text-slate-700">Name</span>
                    <span className="text-slate-400 ml-1">→ fullname, name</span>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <span className="font-semibold text-slate-700">Phone</span>
                    <span className="text-slate-400 ml-1">→ phone, mobile, contact</span>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <span className="font-semibold text-slate-700">Email</span>
                    <span className="text-slate-400 ml-1">→ email, emailaddress</span>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <span className="font-semibold text-slate-700">School</span>
                    <span className="text-slate-400 ml-1">→ school, institution</span>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <span className="font-semibold text-slate-700">Preferences</span>
                    <span className="text-slate-400 ml-1">→ 1st/2nd/3rd pref</span>
                  </div>
                  <div className="bg-white rounded-lg p-2 border border-slate-100">
                    <span className="font-semibold text-slate-700">Food Pref</span>
                    <span className="text-slate-400 ml-1">→ food, dietary, veg</span>
                  </div>
                </div>
                <div className="mt-3 bg-blue-50 rounded-lg p-2 border border-blue-100">
                  <span className="text-xs font-semibold text-blue-700">Committee Questions</span>
                  <span className="text-xs text-blue-500 ml-1">→ Any column with "answer", "why", "what", etc. + committee name is auto-linked to that committee</span>
                </div>
              </div>


            </div>
          </div>
        )}

        {tab === "delegates" && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <input
                type="text"
                placeholder="Search name, email, school, phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex-1 max-w-md px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button onClick={() => loadDelegates()} className="px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition">
                Search
              </button>
              <span className="text-xs text-slate-400">{delegates.length} delegates</span>
            </div>
            <AdminDelegateList delegates={delegates} onUndo={handleUndo} />
          </div>
        )}

        {tab === "unallocated" && (
          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-4">Unallocated Delegates</h2>
            <p className="text-sm text-slate-500 mb-4">These delegates were rejected from all their preferred committees.</p>
            <AdminDelegateList delegates={delegates} onUndo={handleUndo} />
          </div>
        )}

        {tab === "activity" && (
          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-4">Activity Log</h2>
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="max-h-[600px] overflow-y-auto">
                {activity.length === 0 && (
                  <div className="p-8 text-center text-slate-400">No activity yet</div>
                )}
                {activity.map((a) => (
                  <div key={a.id} className="flex items-start gap-4 px-5 py-4 border-b border-slate-50 hover:bg-slate-50">
                    <div className={`w-2 h-2 mt-2 rounded-full flex-shrink-0 ${
                      a.action === "accepted" ? "bg-green-500" :
                      a.action === "rejected" ? "bg-red-500" :
                      a.action === "undone" ? "bg-purple-500" :
                      "bg-blue-500"
                    }`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-slate-900">
                        <span className="font-medium">{a.delegateName}</span>
                        {" — "}
                        <span className={
                          a.action === "accepted" ? "text-green-600 font-medium" :
                          a.action === "rejected" ? "text-red-600 font-medium" :
                          a.action === "undone" ? "text-purple-600 font-medium" :
                          "text-blue-600 font-medium"
                        }>{a.action}</span>
                      </p>
                      {a.details && <p className="text-xs text-slate-500 mt-0.5">{a.details}</p>}
                      <p className="text-xs text-slate-400 mt-1">
                        by {a.performedBy} · {new Date(a.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {a.action !== "imported" && a.action !== "undone" && (
                      <button
                        onClick={() => handleUndo(a.delegateId)}
                        className="text-xs text-purple-600 hover:text-purple-700 font-medium px-2 py-1 rounded hover:bg-purple-50 transition flex-shrink-0"
                      >
                        Undo
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    blue: "bg-blue-50 border-blue-200 text-blue-700",
    green: "bg-green-50 border-green-200 text-green-700",
    yellow: "bg-yellow-50 border-yellow-200 text-yellow-700",
    red: "bg-red-50 border-red-200 text-red-700",
  };
  return (
    <div className={`rounded-xl border p-5 ${colors[color]}`}>
      <div className="text-3xl font-bold">{value}</div>
      <div className="text-sm mt-1 opacity-80">{label}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
    accepted: "bg-green-50 text-green-700 border-green-200",
    unallocated: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border ${styles[status] || "bg-slate-50 text-slate-700 border-slate-200"}`}>
      {status}
    </span>
  );
}

function AdminDelegateList({ delegates, onUndo }: { delegates: Delegate[]; onUndo?: (id: number) => void }) {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  if (delegates.length === 0) {
    return <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400">No delegates found</div>;
  }

  return (
    <div className="space-y-2">
      {delegates.map((d) => {
        const isExpanded = expandedId === d.id;
        const responses = (d.responses as { question: string; answer: string; committee?: string }[] | null) || [];

        // Group responses by committee
        const grouped = new Map<string, { question: string; answer: string }[]>();
        for (const r of responses) {
          const key = r.committee || "General";
          if (!grouped.has(key)) grouped.set(key, []);
          grouped.get(key)!.push({ question: r.question, answer: r.answer });
        }

        const statusBg = d.currentStatus === "accepted"
          ? "bg-green-50/50 border-green-200"
          : d.currentStatus === "unallocated"
          ? "bg-red-50/50 border-red-200"
          : "bg-white border-slate-200";

        return (
          <div key={d.id} className={`rounded-xl border transition-all ${statusBg}`}>
            {/* Row Header */}
            <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setExpandedId(isExpanded ? null : d.id)}>
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                {d.name.charAt(0).toUpperCase()}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-900 text-sm">{d.name}</span>
                  <StatusBadge status={d.currentStatus || "pending"} />
                  {d.currentCommittee && (
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                      {d.currentCommittee} (P{d.currentPreferenceLevel})
                    </span>
                  )}
                  {d.selectedCommittee && (
                    <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full border border-green-200">
                      ✓ {d.selectedCommittee}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                  {d.school && <span>{d.school}</span>}
                  {d.grade && <span>• {d.grade}</span>}
                  {d.email && <span>• {d.email}</span>}
                  {d.phone && <span>• {d.phone}</span>}
                  {d.foodPreference && <span>• 🍽️ {d.foodPreference}</span>}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {onUndo && d.currentStatus !== "pending" && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onUndo(d.id); }}
                    className="text-xs text-purple-600 hover:text-purple-700 font-medium px-2 py-1 rounded hover:bg-purple-50 transition"
                  >
                    Undo
                  </button>
                )}
                <span className="text-slate-400 text-xs">{isExpanded ? "▲" : "▼"}</span>
              </div>
            </div>

            {/* Expanded Detail */}
            {isExpanded && (
              <div className="border-t border-slate-100 px-5 py-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left: All Personal Info */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Personal Details</h4>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <DetailField label="Full Name" value={d.name} />
                      <DetailField label="Email" value={d.email} />
                      <DetailField label="Phone" value={d.phone} />
                      <DetailField label="School" value={d.school} />
                      <DetailField label="Grade" value={d.grade} />
                      <DetailField label="City" value={d.city} />
                      <DetailField label="Experience" value={d.experience} />
                      <DetailField label="Food Preference" value={d.foodPreference} />
                    </div>

                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider pt-2">Committee Preferences</h4>
                    <div className="flex gap-2 flex-wrap">
                      <span className={`text-xs px-3 py-1.5 rounded-lg border ${d.currentPreferenceLevel === 1 ? "bg-indigo-100 border-indigo-300 text-indigo-800 font-bold" : "bg-slate-50 border-slate-200 text-slate-600"}`}>
                        1. {d.preference1 || "—"}
                      </span>
                      <span className={`text-xs px-3 py-1.5 rounded-lg border ${d.currentPreferenceLevel === 2 ? "bg-purple-100 border-purple-300 text-purple-800 font-bold" : "bg-slate-50 border-slate-200 text-slate-600"}`}>
                        2. {d.preference2 || "—"}
                      </span>
                      <span className={`text-xs px-3 py-1.5 rounded-lg border ${d.currentPreferenceLevel === 3 ? "bg-pink-100 border-pink-300 text-pink-800 font-bold" : "bg-slate-50 border-slate-200 text-slate-600"}`}>
                        3. {d.preference3 || "—"}
                      </span>
                    </div>

                    {/* Status info */}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2">
                      <DetailField label="Current Committee" value={d.currentCommittee} />
                      <DetailField label="Preference Level" value={d.currentPreferenceLevel ? `P${d.currentPreferenceLevel}` : null} />
                      <DetailField label="Status" value={d.currentStatus} />
                      <DetailField label="Selected Committee" value={d.selectedCommittee} />
                    </div>

                    {/* Rejected from */}
                    {d.rejectedCommittees && (d.rejectedCommittees as string[]).length > 0 && (
                      <div>
                        <h4 className="text-xs font-semibold text-red-500 mb-1">Rejected From</h4>
                        <div className="flex gap-1 flex-wrap">
                          {(d.rejectedCommittees as string[]).map((c) => (
                            <span key={c} className="text-xs bg-red-50 text-red-600 px-2 py-1 rounded border border-red-200">{c}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Internal Notes */}
                    {d.notes && (
                      <div>
                        <h4 className="text-xs font-semibold text-slate-500 mb-1">Internal Notes</h4>
                        <div className="text-sm text-slate-700 bg-yellow-50 p-3 rounded-lg border border-yellow-100 whitespace-pre-wrap">{d.notes}</div>
                      </div>
                    )}

                    {d.rating && (
                      <div>
                        <h4 className="text-xs font-semibold text-slate-500 mb-1">Rating</h4>
                        <div className="text-sm text-yellow-600">{"★".repeat(d.rating)}{"☆".repeat(10 - d.rating)} <span className="text-slate-400 ml-1">{d.rating}/10</span></div>
                      </div>
                    )}
                  </div>

                  {/* Right: Question Responses */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Question Responses</h4>

                    {responses.length === 0 && !d.answer1 && !d.answer2 && (
                      <p className="text-sm text-slate-400">No responses recorded</p>
                    )}

                    {Array.from(grouped.entries()).map(([committee, items]) => (
                      <div key={committee}>
                        <h5 className="text-xs font-bold text-blue-600 mb-2 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                          {committee === "General" ? "General Questions" : `${committee} Questions`}
                        </h5>
                        <div className="space-y-2">
                          {items.map((item, idx) => (
                            <div key={idx} className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                              <div className="text-xs font-medium text-slate-500 mb-1">{item.question}</div>
                              <div className="text-sm text-slate-800 leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap">
                                {item.answer}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    {/* Legacy fallback */}
                    {responses.length === 0 && d.answer1 && (
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                        <div className="text-xs font-medium text-slate-500 mb-1">Answer 1</div>
                        <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">{d.answer1}</div>
                      </div>
                    )}
                    {responses.length === 0 && d.answer2 && (
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                        <div className="text-xs font-medium text-slate-500 mb-1">Answer 2</div>
                        <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">{d.answer2}</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-400">{label}</div>
      <div className="text-sm text-slate-800 mt-0.5">{value || "—"}</div>
    </div>
  );
}
