"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { useAuthUser } from "@/components/dashboard-shell";
import { PageLoading } from "@/components/page-loading";

type EmployeeRow = {
  _id: string;
  employeeCode: string;
  name: string;
  email?: string;
  department?: string;
  departmentId?: string | null;
  designation?: string;
  jobRoleId?: string | null;
  status?: string;
  joiningDate?: string;
};

type MasterRow = { _id: string; code: string; name: string };

const emptyForm = {
  employeeCode: "",
  name: "",
  email: "",
  departmentId: "",
  jobRoleId: "",
  status: "active",
  joiningDate: "",
};

function isoDateOnly(v?: string | Date | null) {
  if (!v) return "";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export default function EmployeesPage() {
  const user = useAuthUser();
  const canMutate = user?.role === "admin" || user?.role === "it_manager";

  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [departments, setDepartments] = useState<MasterRow[]>([]);
  const [jobRoles, setJobRoles] = useState<MasterRow[]>([]);
  const [initialLoad, setInitialLoad] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState("");

  const load = useCallback(() => {
    return Promise.all([
      apiFetch<EmployeeRow[]>("/employees"),
      apiFetch<MasterRow[]>("/departments?activeOnly=true").catch(() => []),
      apiFetch<MasterRow[]>("/job-roles?activeOnly=true").catch(() => []),
    ])
      .then(([emps, depts, roles]) => {
        setRows(emps);
        setDepartments(depts);
        setJobRoles(roles);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Load failed"),
      );
  }, []);

  useEffect(() => {
    void load().finally(() => setInitialLoad(false));
  }, [load]);

  const visibleRows = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      if (r.name.toLowerCase().includes(q)) return true;
      if (r.employeeCode.toLowerCase().includes(q)) return true;
      if (r._id.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [rows, peopleSearch]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(row: EmployeeRow) {
    setEditingId(row._id);
    setForm({
      employeeCode: row.employeeCode,
      name: row.name,
      email: row.email ?? "",
      departmentId: row.departmentId ? String(row.departmentId) : "",
      jobRoleId: row.jobRoleId ? String(row.jobRoleId) : "",
      status: row.status ?? "active",
      joiningDate: isoDateOnly(row.joiningDate),
    });
    setDialogOpen(true);
  }

  async function saveEmployee(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        departmentId: form.departmentId || undefined,
        jobRoleId: form.jobRoleId || undefined,
        status: form.status,
      };
      const em = form.email.trim();
      if (em) body.email = em.toLowerCase();
      else if (editingId) body.email = "";
      if (form.joiningDate) body.joiningDate = form.joiningDate;

      if (editingId) {
        await apiFetch(`/employees/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        toast.success("Employee updated");
      } else {
        await apiFetch("/employees", {
          method: "POST",
          body: JSON.stringify({
            employeeCode: form.employeeCode.trim(),
            ...body,
          }),
        });
        toast.success("Employee created");
      }
      setDialogOpen(false);
      load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Save failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/employees/${deleteTarget._id}`, { method: "DELETE" });
      toast.success("Employee archived");
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">People</h1>
          <p className="text-muted-foreground">
            Employee records used for assignments and accountability.
          </p>
        </div>
        {canMutate ? (
          <Button type="button" onClick={openCreate} className="gap-2">
            <Plus className="size-4" />
            Add employee
          </Button>
        ) : null}
      </div>

      <Card className="border-border/80 shadow-sm">
        <CardHeader>
          <CardTitle>Directory</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {initialLoad ? (
            <PageLoading label="Loading people…" className="py-8" />
          ) : (
            <>
          {error && !dialogOpen ? (
            <p className="mb-4 text-sm text-destructive">{error}</p>
          ) : null}
          <div className="mb-4 max-w-md space-y-1.5">
            <Label htmlFor="people-search" className="text-muted-foreground text-xs">
              Search by name or ID
            </Label>
            <Input
              id="people-search"
              placeholder="Name, employee ID, or record ID…"
              value={peopleSearch}
              onChange={(e) => setPeopleSearch(e.target.value)}
              className="h-8"
            />
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                {canMutate ? <TableHead className="text-right" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((r) => (
                <TableRow key={r._id}>
                  <TableCell className="font-mono text-xs">
                    {r.employeeCode}
                  </TableCell>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.email ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.department ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.designation ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{r.status ?? "active"}</Badge>
                  </TableCell>
                  {canMutate ? (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${r.name}`}
                          onClick={() => openEdit(r)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${r.name}`}
                          onClick={() => setDeleteTarget(r)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {visibleRows.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {rows.length === 0
                ? "No employees in the directory yet."
                : "No people match your search."}
            </p>
          ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit employee" : "Add employee"}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? "Employee ID is fixed after creation. Email is optional and must be unique when set."
                : "Employee ID must be unique. Email is optional (e.g. after spreadsheet import)."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEmployee} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="e-code">Employee ID</Label>
              <Input
                id="e-code"
                value={form.employeeCode}
                onChange={(e) =>
                  setForm((f) => ({ ...f, employeeCode: e.target.value }))
                }
                required
                disabled={!!editingId}
                className={editingId ? "opacity-70" : ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-name">Name</Label>
              <Input
                id="e-name"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-email">Email</Label>
              <Input
                id="e-email"
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, email: e.target.value }))
                }
                placeholder="Optional"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-dept">Department</Label>
              <select
                id="e-dept"
                className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
                value={form.departmentId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, departmentId: e.target.value }))
                }
              >
                <option value="">—</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-role">Job role</Label>
              <select
                id="e-role"
                className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
                value={form.jobRoleId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, jobRoleId: e.target.value }))
                }
              >
                <option value="">—</option>
                {jobRoles.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-status">Status</Label>
              <select
                id="e-status"
                className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value }))
                }
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-join">Joining date</Label>
              <Input
                id="e-join"
                type="date"
                value={form.joiningDate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, joiningDate: e.target.value }))
                }
              />
            </div>
            {error && dialogOpen ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : editingId ? "Save" : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent showClose={false} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Archive this employee?</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `${deleteTarget.employeeCode} — ${deleteTarget.name} will be soft-deleted.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={confirmDelete}
            >
              {deleting ? "Archiving…" : "Archive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
