"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuthUser } from "@/components/dashboard-shell";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "types" | "departments" | "roles";

type AssetTypeRow = {
  _id: string;
  code: string;
  name: string;
  description?: string;
  sortOrder?: number;
  isActive: boolean;
};

type DeptRow = {
  _id: string;
  code: string;
  name: string;
  isActive: boolean;
};

type JobRoleRow = { _id: string; code: string; name: string; isActive: boolean };

export default function MastersSettingsPage() {
  const user = useAuthUser();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("types");

  const [types, setTypes] = useState<AssetTypeRow[]>([]);
  const [depts, setDepts] = useState<DeptRow[]>([]);
  const [roles, setRoles] = useState<JobRoleRow[]>([]);
  const [listLoading, setListLoading] = useState(true);

  const [dialog, setDialog] = useState<{
    kind: Tab;
    mode: "create" | "edit";
    id: string | null;
  } | null>(null);
  const [form, setForm] = useState({
    code: "",
    name: "",
    description: "",
    sortOrder: "0",
    isActive: true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user && user.role !== "admin") {
      router.replace("/");
    }
  }, [user, router]);

  const loadTypes = useCallback(() => {
    apiFetch<AssetTypeRow[]>("/asset-types")
      .then(setTypes)
      .catch(() => toast.error("Could not load asset types"));
  }, []);
  const loadDepts = useCallback(() => {
    apiFetch<DeptRow[]>("/departments")
      .then(setDepts)
      .catch(() => toast.error("Could not load departments"));
  }, []);
  const loadRoles = useCallback(() => {
    apiFetch<JobRoleRow[]>("/job-roles")
      .then(setRoles)
      .catch(() => toast.error("Could not load job roles"));
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") return;
    setListLoading(true);
    void Promise.all([
      apiFetch<AssetTypeRow[]>("/asset-types")
        .then(setTypes)
        .catch(() => {
          toast.error("Could not load asset types");
        }),
      apiFetch<DeptRow[]>("/departments")
        .then(setDepts)
        .catch(() => {
          toast.error("Could not load departments");
        }),
      apiFetch<JobRoleRow[]>("/job-roles")
        .then(setRoles)
        .catch(() => {
          toast.error("Could not load job roles");
        }),
    ]).finally(() => setListLoading(false));
  }, [user?.role]);

  function openCreate(kind: Tab) {
    setDialog({ kind, mode: "create", id: null });
    setForm({
      code: "",
      name: "",
      description: "",
      sortOrder: "0",
      isActive: true,
    });
  }

  function openEdit(kind: Tab, row: { _id: string; code: string; name: string; description?: string; sortOrder?: number; isActive?: boolean }) {
    setDialog({ kind, mode: "edit", id: row._id });
    setForm({
      code: row.code,
      name: row.name,
      description: "description" in row && row.description ? row.description : "",
      sortOrder:
        "sortOrder" in row && row.sortOrder !== undefined
          ? String(row.sortOrder)
          : "0",
      isActive: row.isActive !== false,
    });
  }

  async function saveMaster(e: React.FormEvent) {
    e.preventDefault();
    if (!dialog) return;
    setSaving(true);
    try {
      const base = {
        code: form.code.trim(),
        name: form.name.trim(),
      };
      if (dialog.kind === "types") {
        const body = {
          ...base,
          description: form.description.trim() || undefined,
          sortOrder: Number(form.sortOrder) || 0,
          isActive: form.isActive,
        };
        if (dialog.mode === "create") {
          await apiFetch("/asset-types", {
            method: "POST",
            body: JSON.stringify(body),
          });
        } else if (dialog.id) {
          await apiFetch(`/asset-types/${dialog.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        }
        loadTypes();
      } else if (dialog.kind === "departments") {
        const body = { ...base, isActive: form.isActive };
        if (dialog.mode === "create") {
          await apiFetch("/departments", {
            method: "POST",
            body: JSON.stringify(body),
          });
        } else if (dialog.id) {
          await apiFetch(`/departments/${dialog.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        }
        loadDepts();
      } else {
        const body = { ...base, isActive: form.isActive };
        if (dialog.mode === "create") {
          await apiFetch("/job-roles", {
            method: "POST",
            body: JSON.stringify(body),
          });
        } else if (dialog.id) {
          await apiFetch(`/job-roles/${dialog.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        }
        loadRoles();
      }
      toast.success("Saved");
      setDialog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function softDelete(
    kind: Tab,
    id: string,
    label: string,
  ) {
    if (!confirm(`Archive “${label}”? References may block this.`)) return;
    try {
      if (kind === "types") {
        await apiFetch(`/asset-types/${id}`, { method: "DELETE" });
        loadTypes();
      } else if (kind === "departments") {
        await apiFetch(`/departments/${id}`, { method: "DELETE" });
        loadDepts();
      } else {
        await apiFetch(`/job-roles/${id}`, { method: "DELETE" });
        loadRoles();
      }
      toast.success("Archived");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  if (!user) {
    return <PageLoading label="Checking access…" className="py-8" />;
  }
  if (user.role !== "admin") {
    return null;
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "types", label: "Asset types" },
    { id: "departments", label: "Departments" },
    { id: "roles", label: "Job roles" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Master data</h1>
        <p className="text-muted-foreground">
          Canonical lists for dropdowns and reporting — admin only.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              tab === t.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {listLoading ? (
        <PageLoading label="Loading master data…" className="py-12" />
      ) : (
        <>
      {tab === "types" ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Asset types</CardTitle>
            <Button
              type="button"
              size="sm"
              className="gap-1"
              onClick={() => openCreate("types")}
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {types.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell className="font-mono text-xs">{r.code}</TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>{r.sortOrder ?? 0}</TableCell>
                    <TableCell>{r.isActive ? "yes" : "no"}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit("types", r)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => softDelete("types", r._id, r.name)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {tab === "departments" ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Departments</CardTitle>
            <Button
              type="button"
              size="sm"
              className="gap-1"
              onClick={() => openCreate("departments")}
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {depts.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell className="font-mono text-xs">{r.code}</TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>{r.isActive ? "yes" : "no"}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit("departments", r)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          softDelete("departments", r._id, r.name)
                        }
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {tab === "roles" ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Job roles</CardTitle>
            <Button
              type="button"
              size="sm"
              className="gap-1"
              onClick={() => openCreate("roles")}
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell className="font-mono text-xs">{r.code}</TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>{r.isActive ? "yes" : "no"}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit("roles", r)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => softDelete("roles", r._id, r.name)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
        </>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog?.mode === "create" ? "Add record" : "Edit record"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={saveMaster} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="m-code">Code</Label>
              <Input
                id="m-code"
                value={form.code}
                onChange={(e) =>
                  setForm((f) => ({ ...f, code: e.target.value }))
                }
                required
                disabled={dialog?.mode === "edit"}
                className={dialog?.mode === "edit" ? "opacity-70" : ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="m-name">Name</Label>
              <Input
                id="m-name"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                required
              />
            </div>
            {dialog?.kind === "types" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="m-desc">Description</Label>
                  <Input
                    id="m-desc"
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="m-sort">Sort order</Label>
                  <Input
                    id="m-sort"
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, sortOrder: e.target.value }))
                    }
                  />
                </div>
              </>
            ) : null}
            <div className="flex items-center gap-2">
              <input
                id="m-active"
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm((f) => ({ ...f, isActive: e.target.checked }))
                }
                className="size-4 rounded border-input"
              />
              <Label htmlFor="m-active" className="font-normal">
                Active
              </Label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialog(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
