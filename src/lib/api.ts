function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("ismun_token");
}

function authParams(): string {
  const token = getToken();
  return token ? `token=${encodeURIComponent(token)}` : "";
}

function appendToken(url: string): string {
  const param = authParams();
  if (!param) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}${param}`;
}

export async function apiGet<T>(url: string): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(appendToken(url), { headers });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || "Request failed");
  }
  return res.json() as Promise<T>;
}

export async function apiPost<T>(url: string, body: unknown): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(appendToken(url), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || "Request failed");
  }
  return res.json() as Promise<T>;
}

export async function apiUpload<T>(url: string, formData: FormData): Promise<T> {
  const token = getToken();
  const res = await fetch(appendToken(url), {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || "Upload failed");
  }
  return res.json() as Promise<T>;
}

export async function apiDownload(url: string): Promise<void> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(appendToken(url), { headers });
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "delegates.xlsx";
  a.click();
  URL.revokeObjectURL(a.href);
}
