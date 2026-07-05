"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem("ismun_token");
    const userData = localStorage.getItem("ismun_user");
    if (token && userData) {
      const user = JSON.parse(userData);
      if (user.role === "admin") router.push("/admin");
      else router.push("/committee");
    }
  }, [router]);

  useEffect(() => {
    // Auto-seed on first load
    fetch("/api/seed", { method: "POST" }).catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      localStorage.setItem("ismun_token", data.token);
      localStorage.setItem("ismun_user", JSON.stringify(data.user));
      
      // Also set cookie from client side as reliable fallback
      document.cookie = `ismun_token=${data.token}; path=/; max-age=${60*60*24}; samesite=lax`;

      if (data.user.role === "admin") {
        router.push("/admin");
      } else {
        router.push("/committee");
      }
    } catch (err) {
      setError("Cannot connect to server. Make sure PostgreSQL is running and .env is configured. See SETUP.md for help.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950">
      <div className="w-full max-w-md px-4">
        <div className="bg-white/10 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 p-8">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 mb-4">
              <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-white">ISMUN Portal</h1>
            <p className="text-blue-200 mt-1 text-sm">Delegate Allocation System</p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-blue-200 mb-1.5">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-blue-300/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                placeholder="Enter username"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-blue-200 mb-1.5">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-blue-300/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                placeholder="Enter password"
                required
              />
            </div>

            {error && (
              <div className="bg-red-500/20 border border-red-500/30 rounded-xl px-4 py-3 text-red-200 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-transparent disabled:opacity-50 transition shadow-lg"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          {/* Quick Credentials */}
          <div className="mt-6 pt-6 border-t border-white/10">
            <p className="text-xs text-blue-300/70 text-center mb-3">Quick Access</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setUsername("admin"); setPassword("admin"); }}
                className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-3 py-2 text-blue-200 transition"
              >
                👑 Admin
              </button>
              <button
                onClick={() => { setUsername("UNSC"); setPassword("UNSC"); }}
                className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-3 py-2 text-blue-200 transition"
              >
                🏛️ UNSC EB
              </button>
              <button
                onClick={() => { setUsername("UNHRC"); setPassword("UNHRC"); }}
                className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-3 py-2 text-blue-200 transition"
              >
                🏛️ UNHRC EB
              </button>
              <button
                onClick={() => { setUsername("AIPPM"); setPassword("AIPPM"); }}
                className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-3 py-2 text-blue-200 transition"
              >
                🏛️ AIPPM EB
              </button>
            </div>
            <p className="text-xs text-blue-400/40 text-center mt-3">Username &amp; Password = Committee Name</p>
          </div>
        </div>
      </div>
    </div>
  );
}
