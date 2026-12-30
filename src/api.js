import { getIdToken } from "./auth.js";

const API_BASE_URL = `${(import.meta.env.VITE_API_BASE_URL || "https://dashboard-api.openprio.nl").replace(/\/$/, "")}/`;

async function fetchWithAuth(path, options = {}) {
  const token = await getIdToken();
  const url = `${API_BASE_URL}${path.startsWith("/") ? path.slice(1) : path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
      ...options.headers,
    },
  });
  return response;
}

async function fetchPublic(path, options = {}) {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path.slice(1) : path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  return response;
}

// Endpoints

export async function getCurrentUser() {
  const response = await fetchWithAuth("/me");
  if (!response.ok) {
    throw new Error("Failed to get current user info");
  }
  return await response.json();
}

export async function listUsers() {
  const response = await fetchWithAuth("/admin/users");
  if (!response.ok) {
    throw new Error("Failed to list users");
  }
  return await response.json();
}

export async function createUser(email, role = "user") {
  const response = await fetchWithAuth("/admin/users", {
    method: "POST",
    body: JSON.stringify({ email, role }),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to create user");
  }
  return await response.json();
}

export async function deleteUser(email) {
  const response = await fetchWithAuth(`/admin/users/${encodeURIComponent(email)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to delete user");
  }
  // 204 No Content
  return;
}

export async function getReportPreferences() {
  const response = await fetchWithAuth("/me/report-preferences");
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to get report preferences");
  }
  return await response.json();
}

export async function getIntersectionPassageBoxplots(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const response = await fetchWithAuth(
    `/intersection_passage_boxplots?${query.toString()}`,
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to load intersection boxplots");
  }
  return await response.json();
}

// Vehicle credentials

export async function getVehicleRoute(dataOwnerCode, vehicleNumber, feed) {
  const feedParam = feed != null ? `&feed=${encodeURIComponent(feed)}` : "";
  const response = await fetchWithAuth(
    `/vehicle_route?data_owner_code=${encodeURIComponent(dataOwnerCode)}&vehicle_number=${encodeURIComponent(vehicleNumber)}${feedParam}`,
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to get vehicle route");
  }
  return await response.json();
}

export async function listVehicleCredentials(dataOwnerCode) {
  const response = await fetchWithAuth(
    `/vehicle_credentials?data_owner_code=${encodeURIComponent(dataOwnerCode)}`,
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to list vehicle credentials");
  }
  return await response.json();
}

export async function generateVehicleCredentials(entries) {
  const response = await fetchWithAuth(
    "/vehicle_credentials/generate?format=json",
    {
      method: "POST",
      body: JSON.stringify(entries),
    },
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to generate vehicle credentials");
  }
  return await response.json();
}

export async function resetVehicleCredential(dataOwnerCode, vehicleNumber) {
  const response = await fetchWithAuth(
    `/vehicle_credentials/${encodeURIComponent(dataOwnerCode)}/${encodeURIComponent(vehicleNumber)}/reset`,
    { method: "POST" },
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to reset vehicle credential");
  }
  // 204 No Content
  return;
}

export async function deleteVehicleCredential(dataOwnerCode, vehicleNumber) {
  const response = await fetchWithAuth(
    `/vehicle_credentials/${encodeURIComponent(dataOwnerCode)}/${encodeURIComponent(vehicleNumber)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to delete vehicle credential");
  }
  // 204 No Content
  return;
}

/**
 * Upserts the per-data-owner settings of a user (admin only).
 * `settings` is sent as-is, e.g.:
 * { can_manage_vehicle_credentials: true, daily_openprio_detection_report: false }
 */
export async function setDataOwnerSettings(email, dataOwnerCode, settings) {
  const response = await fetchWithAuth(
    `/admin/users/${encodeURIComponent(email)}/data-owners/${encodeURIComponent(dataOwnerCode)}`,
    {
      method: "PUT",
      body: JSON.stringify(settings),
    },
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to update data owner settings");
  }
  // 204 No Content
  return;
}

export async function forgotPassword(email) {
  const response = await fetchPublic("/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to send reset email");
  }
  return await response.json();
}

export async function resetPassword(token, newPassword) {
  const response = await fetchPublic("/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Failed to reset password");
  }
  return await response.json();
}
