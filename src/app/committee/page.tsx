"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { apiGet, apiPost, apiDownload } from "@/lib/api";
import type { User, Delegate, ActivityEntry } from "@/lib/types";

type TabType = "pref1" | "pref2" | "pref3" | "accepted" | "activity";

export default function CommitteeDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [delegates, setDelegates] = useState<Delegate[]>([]);
  const [tab, setTab] = useState<TabType>("pref1");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("name_asc");
  const [gradeFilter, setGradeFilter] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("");
  const [expFilter, setExpFilter] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [notification, setNotification] = useState("");
  const [confirmAction, setConfirmAction] = useState<{ id: number; action: string } | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Stats
  const [counts, setCounts] = useState({ total: 0, accepted: 0, pending: 0, pref1: 0, pref2: 0, pref3: 0 });

  useEffect(() => {
    const userData = localStorage.getItem("ismun_user");
    if (!userData) { router.push("/"); return; }
    const u = JSON.parse(userData) as User;
    if (u.role !== "committee") {
      if (u.role === "admin") { router.push("/admin"); return; }
      router.push("/");
      return;
    }
    setUser(u);
    // Ensure cookie is set from localStorage token
    const token = localStorage.getItem("ismun_token");
    if (token) {
      document.cookie = `ismun_token=${token}; path=/; max-age=${60*60*24}; samesite=lax`;
    }
  }, [router]);

  const loadDelegates = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ sortBy });
      if (searchTerm) params.set("search", searchTerm);
      if (gradeFilter) params.set("grade", gradeFilter);
      if (schoolFilter) params.set("school", schoolFilter);
      if (expFilter) params.set("experience", expFilter);

      const all = await apiGet<Delegate[]>(`/api/delegates?${params}`);
      setDelegates(all);

      // Calculate counts
      const pending = all.filter(d => d.currentStatus === "pending");
      const accepted = all.filter(d => d.currentStatus === "accepted");
      setCounts({
        total: all.length,
        accepted: accepted.length,
        pending: pending.length,
        pref1: pending.filter(d => d.currentPreferenceLevel === 1).length,
        pref2: pending.filter(d => d.currentPreferenceLevel === 2).length,
        pref3: pending.filter(d => d.currentPreferenceLevel === 3).length,
      });
    } catch { /* ignore */ }
    setLoading(false);
  }, [user, sortBy, searchTerm, gradeFilter, schoolFilter, expFilter]);

  const loadActivity = useCallback(async () => {
    try {
      const a = await apiGet<ActivityEntry[]>("/api/activity?limit=100");
      setActivity(a);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!user) return;
    loadDelegates();
    loadActivity();
    const interval = setInterval(() => { loadDelegates(); loadActivity(); }, 8000);
    return () => clearInterval(interval);
  }, [user, loadDelegates, loadActivity]);

  const handleAction = async (delegateId: number, action: string) => {
    try {
      const res = await apiPost<{ message: string }>("/api/delegates/action", { delegateId, action });
      showNotification(res.message);
      loadDelegates();
      loadActivity();
      setConfirmAction(null);
    } catch (err) {
      showNotification(err instanceof Error ? err.message : "Action failed");
    }
  };

  const handleBulkAction = async (action: string) => {
    if (selected.size === 0) return;
    try {
      const res = await apiPost<{ message: string }>("/api/delegates/bulk", { ids: Array.from(selected), action });
      showNotification(res.message);
      setSelected(new Set());
      loadDelegates();
      loadActivity();
    } catch (err) {
      showNotification(err instanceof Error ? err.message : "Bulk action failed");
    }
  };

  const handleRate = async (delegateId: number, rating: number) => {
    try {
      await apiPost("/api/delegates/action", { delegateId, action: "rate", rating });
      loadDelegates();
    } catch { /* ignore */ }
  };

  const handleNote = async (delegateId: number, notes: string) => {
    try {
      await apiPost("/api/delegates/action", { delegateId, action: "note", notes });
    } catch { /* ignore */ }
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(""), 4000);
  };

  const toggleSelect = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const selectAll = () => {
    const filtered = getFilteredDelegates();
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map(d => d.id)));
    }
  };

  const getFilteredDelegates = () => {
    if (tab === "accepted") return delegates.filter(d => d.currentStatus === "accepted");
    if (tab === "pref1") return delegates.filter(d => d.currentStatus === "pending" && d.currentPreferenceLevel === 1);
    if (tab === "pref2") return delegates.filter(d => d.currentStatus === "pending" && d.currentPreferenceLevel === 2);
    if (tab === "pref3") return delegates.filter(d => d.currentStatus === "pending" && d.currentPreferenceLevel === 3);
    return delegates;
  };

  const handleExport = async () => {
    const params = new URLSearchParams();
    if (user?.committee) params.set("committee", user.committee);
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

  const filteredDelegates = getFilteredDelegates();

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Notification */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white px-6 py-3 rounded-xl shadow-xl text-sm font-medium">
          {notification}
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              {confirmAction.action === "accept" ? "Accept Delegate?" : "Reject Delegate?"}
            </h3>
            <p className="text-sm text-slate-500 mb-6">
              {confirmAction.action === "accept"
                ? "This delegate will be permanently accepted into this committee."
                : "This delegate will be moved to their next preference committee."}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmAction(null)}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm font-medium hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => handleAction(confirmAction.id, confirmAction.action)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition ${
                  confirmAction.action === "accept"
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {confirmAction.action === "accept" ? "Accept" : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center">
                <span className="text-white text-xs font-bold">EB</span>
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">{user.committee} Executive Board</h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={handleExport} className="text-sm text-slate-600 hover:text-slate-900 font-medium">
                📥 Export
              </button>
              <span className="text-sm text-slate-500">🏛️ {user.username}</span>
              <button onClick={logout} className="text-sm text-red-600 hover:text-red-700 font-medium">
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Stats Bar */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
            <MiniStat label="Total Queue" value={counts.total} />
            <MiniStat label="Accepted" value={counts.accepted} color="green" />
            <MiniStat label="Pending" value={counts.pending} color="yellow" />
            <MiniStat label="1st Pref" value={counts.pref1} color="indigo" />
            <MiniStat label="2nd Pref" value={counts.pref2} color="purple" />
            <MiniStat label="3rd Pref" value={counts.pref3} color="pink" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <nav className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-1 overflow-x-auto py-2">
            {[
              { key: "pref1" as TabType, label: `1st Preference (${counts.pref1})`, color: "indigo" },
              { key: "pref2" as TabType, label: `2nd Preference (${counts.pref2})`, color: "purple" },
              { key: "pref3" as TabType, label: `3rd Preference (${counts.pref3})`, color: "pink" },
              { key: "accepted" as TabType, label: `Accepted (${counts.accepted})`, color: "green" },
              { key: "activity" as TabType, label: "Activity", color: "slate" },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => { setTab(t.key); setSelected(new Set()); }}
                className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
                  tab === t.key ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {tab === "activity" ? (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="max-h-[600px] overflow-y-auto">
              {activity.length === 0 && (
                <div className="p-8 text-center text-slate-400">No activity yet</div>
              )}
              {activity.map((a) => (
                <div key={a.id} className="flex items-start gap-4 px-5 py-4 border-b border-slate-50 hover:bg-slate-50">
                  <div className={`w-2 h-2 mt-2 rounded-full flex-shrink-0 ${
                    a.action === "accepted" ? "bg-green-500" :
                    a.action === "rejected" ? "bg-red-500" : "bg-blue-500"
                  }`} />
                  <div className="flex-1">
                    <p className="text-sm text-slate-900">
                      <span className="font-medium">{a.delegateName}</span> — <span className={
                        a.action === "accepted" ? "text-green-600 font-medium" :
                        a.action === "rejected" ? "text-red-600 font-medium" :
                        "text-blue-600 font-medium"
                      }>{a.action}</span>
                    </p>
                    {a.details && <p className="text-xs text-slate-500 mt-0.5">{a.details}</p>}
                    <p className="text-xs text-slate-400 mt-1">{new Date(a.createdAt).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Search & Filters */}
            <div className="flex flex-wrap gap-3 mb-4">
              <input
                type="text"
                placeholder="Search name, email, school, phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex-1 min-w-[200px] max-w-md px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="name_asc">Name A-Z</option>
                <option value="name_desc">Name Z-A</option>
                <option value="school">School</option>
                <option value="grade">Grade</option>
                <option value="experience">Experience</option>
                <option value="time">Submission Time</option>
              </select>
              <input
                type="text"
                placeholder="Grade filter..."
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="w-32 px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="text"
                placeholder="School filter..."
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                className="w-40 px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="text"
                placeholder="Experience..."
                value={expFilter}
                onChange={(e) => setExpFilter(e.target.value)}
                className="w-36 px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Bulk Actions */}
            {tab !== "accepted" && (
              <div className="flex items-center gap-3 mb-4">
                <button onClick={selectAll} className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-50 transition">
                  {selected.size === filteredDelegates.length && filteredDelegates.length > 0 ? "Deselect All" : "Select All"}
                </button>
                {selected.size > 0 && (
                  <>
                    <span className="text-xs text-slate-500">{selected.size} selected</span>
                    <button
                      onClick={() => handleBulkAction("accept")}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 transition"
                    >
                      ✓ Accept Selected
                    </button>
                    <button
                      onClick={() => handleBulkAction("reject")}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 transition"
                    >
                      ✕ Reject Selected
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Delegate Cards */}
            {loading && delegates.length === 0 ? (
              <div className="text-center py-12 text-slate-400">Loading...</div>
            ) : filteredDelegates.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
                <div className="text-4xl mb-3">📭</div>
                <p className="text-slate-500 font-medium">No delegates in this queue</p>
                <p className="text-sm text-slate-400 mt-1">
                  {tab === "pref2" || tab === "pref3"
                    ? "Delegates appear here when rejected from a previous preference"
                    : tab === "accepted"
                    ? "Accept delegates to see them here"
                    : "Upload an Excel file from the admin dashboard"}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredDelegates.map((d) => (
                  <DelegateCard
                    key={d.id}
                    delegate={d}
                    isExpanded={expandedId === d.id}
                    isSelected={selected.has(d.id)}
                    onToggleExpand={() => setExpandedId(expandedId === d.id ? null : d.id)}
                    onToggleSelect={() => toggleSelect(d.id)}
                    onAccept={() => setConfirmAction({ id: d.id, action: "accept" })}
                    onReject={() => setConfirmAction({ id: d.id, action: "reject" })}
                    onRate={(r) => handleRate(d.id, r)}
                    onNote={(n) => handleNote(d.id, n)}
                    showActions={d.currentStatus === "pending"}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function MiniStat({ label, value, color = "slate" }: { label: string; value: number; color?: string }) {
  const colors: Record<string, string> = {
    slate: "text-slate-700",
    green: "text-green-700",
    yellow: "text-yellow-700",
    indigo: "text-indigo-700",
    purple: "text-purple-700",
    pink: "text-pink-700",
  };
  return (
    <div className="text-center">
      <div className={`text-2xl font-bold ${colors[color]}`}>{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}

function DelegateCard({
  delegate: d,
  isExpanded,
  isSelected,
  onToggleExpand,
  onToggleSelect,
  onAccept,
  onReject,
  onRate,
  onNote,
  showActions,
}: {
  delegate: Delegate;
  isExpanded: boolean;
  isSelected: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
  onAccept: () => void;
  onReject: () => void;
  onRate: (r: number) => void;
  onNote: (n: string) => void;
  showActions: boolean;
}) {
  const [noteText, setNoteText] = useState(d.notes || "");
  const [noteTimeout, setNoteTimeoutState] = useState<ReturnType<typeof setTimeout> | null>(null);

  const handleNoteChange = (val: string) => {
    setNoteText(val);
    if (noteTimeout) clearTimeout(noteTimeout);
    const t = setTimeout(() => onNote(val), 1000);
    setNoteTimeoutState(t);
  };

  const prefBadgeColor = d.currentPreferenceLevel === 1
    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
    : d.currentPreferenceLevel === 2
    ? "bg-purple-50 text-purple-700 border-purple-200"
    : "bg-pink-50 text-pink-700 border-pink-200";

  const statusColor = d.currentStatus === "accepted"
    ? "bg-green-50 border-green-200"
    : "bg-white border-slate-200";

  return (
    <div className={`rounded-xl border transition-all ${statusColor} ${isSelected ? "ring-2 ring-blue-500" : ""}`}>
      {/* Collapsed View */}
      <div className="flex items-center gap-4 px-5 py-4">
        {showActions && (
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onToggleSelect}
            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
        )}

        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
          {d.name.charAt(0).toUpperCase()}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-900 truncate">{d.name}</h3>
            <span className={`text-xs px-2 py-0.5 rounded-full border ${prefBadgeColor}`}>
              P{d.currentPreferenceLevel}
            </span>
            {d.rating && (
              <span className="text-xs text-yellow-600">{"★".repeat(d.rating)}</span>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-slate-500">
            {d.school && <span>{d.school}</span>}
            {d.grade && <span>• {d.grade}</span>}
            {d.experience && <span>• Exp: {d.experience}</span>}
            {d.foodPreference && <span>• 🍽️ {d.foodPreference}</span>}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {showActions && (
            <>
              <button
                onClick={onReject}
                className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100 transition"
              >
                Reject
              </button>
              <button
                onClick={onAccept}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 transition"
              >
                Accept
              </button>
            </>
          )}
          <button
            onClick={onToggleExpand}
            className="px-3 py-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition"
          >
            {isExpanded ? "▲" : "▼"}
          </button>
        </div>
      </div>

      {/* Expanded View */}
      {isExpanded && (
        <div className="border-t border-slate-100 px-5 py-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left: Personal Details */}
            <div className="space-y-4">
              <h4 className="text-sm font-bold text-slate-700 uppercase tracking-wider">Personal Details</h4>

              <div className="grid grid-cols-2 gap-3">
                <DetailField label="Email" value={d.email} />
                <DetailField label="Phone" value={d.phone} />
                <DetailField label="School" value={d.school} />
                <DetailField label="Grade" value={d.grade} />
                <DetailField label="City" value={d.city} />
                <DetailField label="Experience" value={d.experience} />
                <DetailField label="Food Preference" value={d.foodPreference} />
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-2">Committee Preferences</h4>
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
              </div>

              {/* Rejected from */}
              {d.rejectedCommittees && (d.rejectedCommittees as string[]).length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-red-500 mb-1">Rejected From</h4>
                  <div className="flex gap-1 flex-wrap">
                    {(d.rejectedCommittees as string[]).map((c) => (
                      <span key={c} className="text-xs bg-red-50 text-red-600 px-2 py-1 rounded border border-red-200">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Rating */}
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-2">Rating</h4>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => (
                    <button
                      key={r}
                      onClick={() => onRate(r)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition ${
                        d.rating && r <= d.rating
                          ? "bg-yellow-400 text-yellow-900"
                          : "bg-slate-100 text-slate-400 hover:bg-yellow-100"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Internal Notes */}
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-2">Internal Notes</h4>
                <textarea
                  value={noteText}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  placeholder="Add private notes about this delegate..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  rows={3}
                />
              </div>
            </div>

            {/* Right: Question Responses */}
            <div className="space-y-4">
              <h4 className="text-sm font-bold text-slate-700 uppercase tracking-wider">Question Responses</h4>

              {(() => {
                const responses = (d.responses as { question: string; answer: string; committee?: string }[] | null) || [];
                
                if (responses.length === 0 && !d.answer1 && !d.answer2) {
                  return <p className="text-sm text-slate-400">No responses recorded</p>;
                }

                // Group responses by committee
                const grouped = new Map<string, { question: string; answer: string }[]>();
                for (const r of responses) {
                  const key = r.committee || "General";
                  if (!grouped.has(key)) grouped.set(key, []);
                  grouped.get(key)!.push({ question: r.question, answer: r.answer });
                }

                return (
                  <div className="space-y-4">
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

                    {/* Legacy answer1/answer2 fallback */}
                    {d.answer1 && responses.length === 0 && (
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                        <div className="text-xs font-medium text-slate-500 mb-1">Answer 1</div>
                        <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">{d.answer1}</div>
                      </div>
                    )}
                    {d.answer2 && responses.length === 0 && (
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                        <div className="text-xs font-medium text-slate-500 mb-1">Answer 2</div>
                        <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">{d.answer2}</div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-400">{label}</div>
      <div className="text-sm text-slate-700 mt-0.5">{value || "—"}</div>
    </div>
  );
}
