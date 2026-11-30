const root = document.querySelector("#app");
const state = { user: null, page: 1, query: "", users: [], pages: 1, total: 0, active: 0, blocked: 0, busy: false };

async function api(path, method = "GET", body) {
  const response = await fetch(path, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || "Request failed. Please try again.");
  return data;
}

function renderLogin(message = "") {
  root.innerHTML = `<section class="admin-login"><div class="admin-lock">♙</div><span class="admin-eyebrow">ADMIN PORTAL · RESTRICTED ACCESS</span><h1>WorkSpot Admin Console</h1><p>Sign in with your administrator account to manage WorkSpot customer accounts.</p><div class="admin-divider"><span>OR SIGN IN WITH ADMIN CREDENTIALS</span></div><form id="admin-login-form"><label>Admin ID / Corporate Email<input name="email" type="email" autocomplete="username" placeholder="admin@example.com" required></label><label>Password<input name="password" type="password" autocomplete="current-password" placeholder="Enter admin password" required></label><p class="admin-message" role="alert">${message}</p><button class="admin-submit" type="submit" ${state.busy ? "disabled" : ""}>${state.busy ? "Signing in…" : "Authorize & Sign In →"}</button></form><small class="admin-note">Only accounts with the administrator role can access this area.</small></section>`;
  root.querySelector("#admin-login-form").addEventListener("submit", login);
}

async function login(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  state.busy = true; renderLogin();
  try {
    const result = await api("/api/login", "POST", { email: form.get("email"), password: form.get("password") });
    if (result.user.role !== "admin") { await api("/api/logout", "POST", {}); throw new Error("This account does not have administrator access."); }
    state.user = result.user; await loadUsers();
  } catch (error) { state.busy = false; renderLogin(error.message); }
}

async function loadUsers() {
  try {
    const params = new URLSearchParams({ page: String(state.page), limit: "8", q: state.query });
    const data = await api(`/api/admin/users?${params}`);
    Object.assign(state, { users: data.users, total: data.total, active: data.active, blocked: data.blocked, pages: data.pages, busy: false });
    renderDashboard();
  } catch (error) { if (error.message.includes("sign in") || error.message.includes("session")) { state.user = null; renderLogin("Your session expired. Sign in again."); } else showNotice(error.message, true); }
}

function renderDashboard() {
  root.innerHTML = `<section class="admin-dashboard"><div class="admin-dashboard-head"><div><span class="admin-eyebrow">WORKSPOT OPERATIONS</span><h1>Admin dashboard</h1><p>Manage customer accounts and monitor your WorkSpot platform.</p></div><div class="admin-identity"><i></i><span>${escapeHtml(state.user?.name || "Administrator")}</span><img src="/workspot-logo.png" alt="WorkSpot"></div></div>
    <div class="admin-stats"><article><small>REGISTERED CUSTOMERS</small><strong>${state.total}</strong><span>Customer accounts</span></article><article><small>ACTIVE ACCOUNTS</small><strong>${state.active}</strong><span>Can access WorkSpot</span></article><article><small>BLOCKED ACCOUNTS</small><strong>${state.blocked}</strong><span>Restricted accounts</span></article><article><small>ADMIN ACCOUNT</small><strong>●</strong><span>Signed in securely</span></article></div>
    <div class="admin-category-strip">${[["⚡", "Electrical"], ["♢", "Plumbing"], ["▤", "Cleaning"], ["▧", "Painting"], ["⌁", "Carpentry"], ["⌂", "Construction"], ["▣", "Appliances"], ["❀", "Gardening"]].map(([icon, name]) => `<span><b>${icon}</b>${name}</span>`).join("")}</div>
    <section class="admin-workspace"><div class="admin-user-panel"><div class="admin-panel-head"><div><h2>Customer Accounts</h2><p>Search, review, and manage registered users.</p></div><button class="admin-logout" id="logout">Sign out</button></div><div class="admin-search"><span>⌕</span><input id="user-search" value="${escapeHtml(state.query)}" placeholder="Search by name or email"><button id="clear-search" ${state.query ? "" : "disabled"}>Clear</button></div><div class="admin-table-wrap"><table><thead><tr><th>CUSTOMER</th><th>EMAIL</th><th>REGISTERED</th><th>ACCOUNT STATUS</th><th>ACTION</th></tr></thead><tbody>${state.users.length ? state.users.map((user) => `<tr><td><div class="admin-user-cell"><span class="admin-avatar">${escapeHtml((user.name || "U").slice(0, 1).toUpperCase())}</span><strong>${escapeHtml(user.name || "Unnamed")}</strong></div></td><td>${escapeHtml(user.email || "")}</td><td>${new Date(user.createdAt).toLocaleDateString()}</td><td><span class="admin-status ${user.blocked ? "is-blocked" : ""}">${user.blocked ? "Blocked" : "Active"}</span></td><td><button class="admin-toggle ${user.blocked ? "unblock" : "block"}" data-id="${escapeHtml(user.id)}" data-blocked="${Boolean(user.blocked)}">${user.blocked ? "Unblock" : "Block"}</button></td></tr>`).join("") : `<tr><td colspan="5" class="admin-empty">No registered customers found.</td></tr>`}</tbody></table></div><div class="admin-pager"><span>Showing ${state.users.length ? (state.page - 1) * 8 + 1 : 0}–${Math.min(state.page * 8, state.total)} of ${state.total} customers</span><div><button id="previous" ${state.page <= 1 ? "disabled" : ""}>‹</button><b>${state.page} / ${state.pages}</b><button id="next" ${state.page >= state.pages ? "disabled" : ""}>›</button></div></div></div>
      <aside class="admin-side-panel"><article><h2>Help Messages <button>Support</button></h2><p>Customer help conversations will appear here when support messaging is enabled.</p><span class="module-tag">Support module</span></article><article><h2>Reported Workers</h2><p>Worker reports and safety reviews will appear here when worker management is enabled.</p><span class="module-tag">Safety module</span></article></aside></section>
    <section class="admin-applications"><h2>Worker Applications <span>Next platform module</span></h2><p>Technician applications will be managed here once worker registration is connected.</p><a href="/">Return to customer website →</a></section></section>`;
  root.querySelector("#logout").addEventListener("click", logout);
  const search = root.querySelector("#user-search"); let debounce;
  search.addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(() => { state.query = search.value.trim(); state.page = 1; loadUsers(); }, 250); });
  root.querySelector("#clear-search").addEventListener("click", () => { state.query = ""; state.page = 1; loadUsers(); });
  root.querySelector("#previous").addEventListener("click", () => { state.page--; loadUsers(); });
  root.querySelector("#next").addEventListener("click", () => { state.page++; loadUsers(); });
  root.querySelectorAll(".admin-toggle").forEach((button) => button.addEventListener("click", () => toggleUser(button.dataset.id, button.dataset.blocked === "true")));
}

async function toggleUser(id, blocked) {
  const action = blocked ? "unblock" : "block";
  if (!window.confirm(`Are you sure you want to ${action} this account?`)) return;
  try { await api(`/api/admin/users/${encodeURIComponent(id)}/block`, "PATCH", { blocked: !blocked }); await loadUsers(); }
  catch (error) { showNotice(error.message, true); }
}

async function logout() { try { await api("/api/logout", "POST", {}); } finally { state.user = null; renderLogin(); } }
function showNotice(message, error = false) { const notice = document.createElement("p"); notice.className = `admin-notice ${error ? "error" : ""}`; notice.textContent = message; root.prepend(notice); setTimeout(() => notice.remove(), 4000); }
function escapeHtml(value = "") { return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]); }

api("/api/me").then(({ user }) => { if (user.role === "admin") { state.user = user; loadUsers(); } else renderLogin(); }).catch(() => renderLogin());
