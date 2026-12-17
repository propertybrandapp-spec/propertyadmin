import { useState, useEffect } from "react";
import AdminLayout from "./AdminLayout";
import { fetchAdminUsers, updateAdminRole, removeAdminUser, fetchClientProfiles } from "../../lib/adminUsers";

const ROLE_STYLES = {
  super_admin: { bg: "#FEF3C7", color: "#F59E0B", label: "Super Admin" },
  admin: { bg: "#EFF6FF", color: "#1565C0", label: "Admin" },
  staff: { bg: "#F1F5F9", color: "#6B7280", label: "Staff" },
};

function RoleBadge({ role }) {
  const s = ROLE_STYLES[role] || ROLE_STYLES.staff;
  return <span className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ background: s.bg, color: s.color }}>{s.label}</span>;
}

// ── Main Export ───────────────────────────────────────────────────────────────
export default function AdminUsers({ onNavigate, onLogout, adminProfile }) {
  const [tab, setTab] = useState("clients"); // "clients" | "admins"
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [busyIds, setBusyIds] = useState([]);
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [copied, setCopied] = useState(false);

  const isSuperAdmin = adminProfile?.role === "super_admin";

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const [adminsRes, clientsRes] = await Promise.all([fetchAdminUsers(), fetchClientProfiles()]);
    setUsers(adminsRes.data);
    setClients(clientsRes.data);
    const err = adminsRes.error || clientsRes.error;
    setErrorMsg(err ? (err.message || "Couldn't load users — check your Supabase connection.") : "");
    setLoading(false);
  }

  async function handleRoleChange(user, role) {
    setBusyIds((b) => [...b, user.id]);
    await updateAdminRole(user.dbId, role);
    await load();
    setBusyIds((b) => b.filter((x) => x !== user.id));
  }

  async function handleRemove(user) {
    setBusyIds((b) => [...b, user.id]);
    await removeAdminUser(user.dbId);
    await load();
    setConfirmRemoveId(null);
    setBusyIds((b) => b.filter((x) => x !== user.id));
  }

  const sqlSnippet = `insert into public.admin_profiles (id, full_name, role)\nvalues ('paste-the-new-users-auth-uuid-here', 'Their Name', 'staff');`;

  function copySql() {
    navigator.clipboard?.writeText(sqlSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <AdminLayout activePage="users" onNavigate={onNavigate} onLogout={onLogout} adminProfile={adminProfile} title="Users & Visitors" subtitle="Track Google / Website Sign-Ins and manage admin access">
      <div className="max-w-4xl space-y-5">

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("clients")}
            className="text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
            style={{
              background: tab === "clients" ? "#1565C0" : "#FFFFFF",
              color: tab === "clients" ? "#FFFFFF" : "#4B5563",
              border: `1px solid ${tab === "clients" ? "#1565C0" : "#E2E8F0"}`,
            }}
          >
            🔐 Website Sign-Ins ({clients.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("admins")}
            className="text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
            style={{
              background: tab === "admins" ? "#1565C0" : "#FFFFFF",
              color: tab === "admins" ? "#FFFFFF" : "#4B5563",
              border: `1px solid ${tab === "admins" ? "#1565C0" : "#E2E8F0"}`,
            }}
          >
            🛡️ Admin Team ({users.length})
          </button>
        </div>

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl text-sm font-semibold" style={{ background: "#FEE2E2", color: "#DC2626" }}>{errorMsg}</div>
        )}

        {tab === "clients" ? (
          <div className="rounded-2xl overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div className="px-6 py-4 flex items-center justify-between border-b" style={{ borderColor: "#F1F5F9" }}>
              <div>
                <h2 className="text-sm font-bold" style={{ color: "#1F2937" }}>Signed-In Website Visitors (Google &amp; Email)</h2>
                <p className="text-xs mt-0.5" style={{ color: "#6B7280" }}>Visitors who signed in via Google or the 5-minute marketing popup also appear in Leads &amp; Notifications.</p>
              </div>
              <button
                type="button"
                onClick={load}
                className="text-xs font-bold px-3 py-1.5 rounded-lg"
                style={{ background: "#EFF6FF", color: "#1565C0" }}
              >
                Refresh
              </button>
            </div>
            {loading ? (
              <div className="flex items-center justify-center py-16 gap-3">
                <span className="text-sm" style={{ color: "#6B7280" }}>Loading signed-in visitors...</span>
              </div>
            ) : clients.length === 0 ? (
              <div className="py-16 text-center text-sm" style={{ color: "#6B7280" }}>
                No website visitors have signed in yet.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: "#F1F5F9" }}>
                {clients.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-4 px-6 py-4 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0">
                      {c.avatarUrl ? (
                        <img src={c.avatarUrl} alt={c.name} className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200" />
                      ) : (
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0" style={{ background: "#1565C0", color: "#FFFFFF" }}>
                          {(c.name || "V").charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold truncate" style={{ color: "#1F2937" }}>{c.name}</p>
                          <span
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                            style={{
                              background: c.provider === "google" ? "#EFF6FF" : "#F1F5F9",
                              color: c.provider === "google" ? "#1565C0" : "#475569",
                            }}
                          >
                            {c.provider === "google" ? "Google" : c.provider || "Email"}
                          </span>
                          {c.signinSource && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                              {c.signinSource}
                            </span>
                          )}
                        </div>
                        <p className="text-xs mt-0.5 truncate" style={{ color: "#6B7280" }}>
                          {[c.email, c.phone, c.city].filter(Boolean).join(" · ") || "No contact info provided yet"}
                        </p>
                      </div>
                    </div>
                    <div className="text-right text-xs shrink-0" style={{ color: "#6B7280" }}>
                      <p>Joined {c.createdAt ? new Date(c.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}</p>
                      {c.lastSeenAt && (
                        <p className="text-[11px] opacity-80">Active {new Date(c.lastSeenAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
        <>

        {/* ── Add new admin — informational, since this must happen via Supabase directly ── */}
        <div className="rounded-2xl p-6" style={{ background: "#EFF6FF", border: "1px solid #1565C0" }}>
          <h2 className="text-sm font-bold mb-2" style={{ color: "#1F2937" }}>Adding a new admin</h2>
          <p className="text-xs mb-3" style={{ color: "#6B7280" }}>
            For security, new admin accounts can't be self-service created from this console — it would let anyone
            grant themselves full access. Instead: create the person a login under{" "}
            <span className="font-semibold">Supabase Dashboard → Authentication → Users → Add User</span>, copy their UUID, then run:
          </p>
          <div className="flex items-start gap-2">
            <pre className="flex-1 text-xs p-3 rounded-lg overflow-x-auto" style={{ background: "#1F2937", color: "#EFF6FF" }}>{sqlSnippet}</pre>
            <button onClick={copySql} className="text-xs font-bold px-3 py-2 rounded-lg shrink-0" style={{ background: "#1565C0", color: "#FFFFFF" }}>
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>

        {/* ── Users list ── */}
        <div className="rounded-2xl overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-3">
              <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24" style={{ color: "#1565C0" }}>
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
                <path d="M22 12a10 10 0 00-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <span className="text-sm" style={{ color: "#6B7280" }}>Loading admin users...</span>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: "#F1F5F9" }}>
              {users.map((user) => {
                const isSelf = user.dbId === adminProfile?.id;
                return (
                  <div key={user.id} className="flex items-center justify-between gap-3 px-6 py-4 flex-wrap" style={{ opacity: busyIds.includes(user.id) ? 0.5 : 1 }}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0" style={{ background: "#1565C0", color: "#FFFFFF" }}>
                        {user.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate" style={{ color: "#1F2937" }}>
                          {user.name} {isSelf && <span className="text-xs font-normal" style={{ color: "#6B7280" }}>(you)</span>}
                        </p>
                        <p className="text-xs" style={{ color: "#6B7280" }}>
                          Joined {user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isSuperAdmin && !isSelf ? (
                        <select
                          value={user.role}
                          onChange={(e) => handleRoleChange(user, e.target.value)}
                          className="text-xs font-semibold px-2.5 py-1.5 rounded-lg"
                          style={{ border: "1px solid #E2E8F0", color: "#1F2937" }}
                        >
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      ) : (
                        <RoleBadge role={user.role} />
                      )}

                      {isSuperAdmin && !isSelf && (
                        confirmRemoveId === user.id ? (
                          <div className="flex items-center gap-1.5">
                            <button onClick={() => handleRemove(user)} className="text-xs font-bold px-2.5 py-1.5 rounded-lg" style={{ background: "#DC2626", color: "#FFFFFF" }}>Confirm</button>
                            <button onClick={() => setConfirmRemoveId(null)} className="text-xs font-bold px-2.5 py-1.5 rounded-lg" style={{ background: "#F1F5F9", color: "#6B7280" }}>Cancel</button>
                          </div>
                        ) : (
                          <button onClick={() => setConfirmRemoveId(user.id)} className="text-xs font-bold px-2.5 py-1.5 rounded-lg" style={{ background: "#FEE2E2", color: "#DC2626" }}>
                            Remove
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {!isSuperAdmin && !loading && (
          <p className="text-xs" style={{ color: "#6B7280" }}>
            Only Super Admins can change roles or remove access. Contact a Super Admin if you need changes made.
          </p>
        )}
        </>
        )}
      </div>
    </AdminLayout>
  );
}
