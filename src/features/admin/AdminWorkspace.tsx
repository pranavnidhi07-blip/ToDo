"use client";

import { useState } from "react";
import { Shield } from "lucide-react";

interface AdminTemplate {
  id: string;
  slug: string;
  title: string;
  audience_label: string;
  is_published: boolean;
}

interface AdminAsset {
  key: string;
  label: string;
  emoji: string;
  default_domain: string;
  is_active: boolean;
}

interface AdminUserRow {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
}

interface AuditRow {
  id: string;
  action: string;
  entity_type: string;
  created_at: string;
}

export function AdminWorkspace({
  initialTemplates,
  initialAssets,
  initialUsers,
  initialAudit,
}: {
  initialTemplates: AdminTemplate[];
  initialAssets: AdminAsset[];
  initialUsers: AdminUserRow[];
  initialAudit: AuditRow[];
}) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [assets, setAssets] = useState(initialAssets);
  const [users, setUsers] = useState(initialUsers);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function toggleTemplatePublished(tpl: AdminTemplate) {
    const res = await fetch("/api/admin/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tpl.id, is_published: !tpl.is_published }),
    });
    if (res.ok) {
      setTemplates((prev) =>
        prev.map((t) => (t.id === tpl.id ? { ...t, is_published: !t.is_published } : t))
      );
      setStatusMsg(`Updated template "${tpl.title}".`);
    }
  }

  async function toggleAssetActive(asset: AdminAsset) {
    const res = await fetch("/api/admin/assets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: asset.key, is_active: !asset.is_active }),
    });
    if (res.ok) {
      setAssets((prev) =>
        prev.map((a) => (a.key === asset.key ? { ...a, is_active: !a.is_active } : a))
      );
      setStatusMsg(`Updated asset "${asset.key}".`);
    }
  }

  async function toggleUserSuspend(u: AdminUserRow) {
    const isBanned = Boolean(u.banned_until && new Date(u.banned_until) > new Date());
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: u.id, suspend: !isBanned }),
    });
    if (res.ok) {
      setUsers((prev) =>
        prev.map((row) =>
          row.id === u.id
            ? { ...row, banned_until: !isBanned ? "2099-01-01T00:00:00Z" : null }
            : row
        )
      );
      setStatusMsg(`Updated account status for ${u.email ?? u.id}.`);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Owner &amp; Admin Console</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Manage starter routine catalog, curated visual assets, and account status. Private user tasks and notes are never accessible here.
        </p>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl bg-[var(--success-bg)] text-[var(--success-fg)] p-3 text-sm font-medium">
          {statusMsg}
        </div>
      )}

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-base font-semibold">Starter Routine Catalog</h2>
        <ul className="divide-y divide-[var(--border-subtle)]">
          {templates.map((tpl) => (
            <li key={tpl.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-medium">{tpl.title}</span>{" "}
                <span className="text-xs text-[var(--text-muted)]">({tpl.audience_label})</span>
              </div>
              <button
                type="button"
                onClick={() => toggleTemplatePublished(tpl)}
                className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 text-xs font-semibold"
              >
                {tpl.is_published ? "Published (Click to Hide)" : "Hidden (Click to Publish)"}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-base font-semibold">Curated Visual Assets Allowlist</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {assets.map((asset) => (
            <button
              key={asset.key}
              type="button"
              onClick={() => toggleAssetActive(asset)}
              className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs"
            >
              <span>
                {asset.emoji} {asset.label}
              </span>
              <span className={asset.is_active ? "text-[var(--success-fg)]" : "text-[var(--text-muted)]"}>
                {asset.is_active ? "Active" : "Disabled"}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-base font-semibold">Accounts (Metadata Only)</h2>
        <ul className="divide-y divide-[var(--border-subtle)]">
          {users.map((u) => {
            const isBanned = Boolean(u.banned_until && new Date(u.banned_until) > new Date());
            return (
              <li key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-sm">{u.email ?? u.id}</span>
                  <p className="text-[var(--text-muted)]">
                    Joined {new Date(u.created_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleUserSuspend(u)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 font-semibold"
                >
                  {isBanned ? "Restore Account" : "Suspend Account"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-base font-semibold">Recent Audit Events</h2>
        <ul className="space-y-1 text-xs text-[var(--text-muted)]">
          {initialAudit.map((ev) => (
            <li key={ev.id}>
              {new Date(ev.created_at).toLocaleString()} — <strong>{ev.action}</strong> ({ev.entity_type})
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
