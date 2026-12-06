const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function api(path, options = {}) {
  const token = localStorage.getItem("ikanasap-token");
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Permintaan tidak dapat diproses.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export function saveSession(token, user) {
  localStorage.setItem("ikanasap-token", token);
  localStorage.setItem("ikanasap-user", JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem("ikanasap-token");
  localStorage.removeItem("ikanasap-user");
}
