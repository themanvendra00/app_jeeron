"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { useAuthUser } from "@/components/dashboard-shell";
import { PageLoading } from "@/components/page-loading";

type PopulatedAssignment = {
  _id: string;
  assignedDate: string;
  returnDate: string | null;
  /** Planned return date; actual return is `returnDate`. */
  expectedReturnDate: string | null;
  expectedReturnNotifiedAt?: string | null;
  active: boolean;
  asset: {
    _id: string;
    assetCode: string;
    name: string;
    serialNumber: string;
    brand?: string;
    model?: string;
    type?: string;
  };
  employee: {
    _id: string;
    name: string;
    employeeCode: string;
    email?: string;
  };
};

type Asset = {
  _id: string;
  assetCode: string;
  name: string;
  status: string;
  serialNumber: string;
  brand?: string;
  model?: string;
  type: string;
};

type Employee = { _id: string; name: string; employeeCode: string };

/** Dropdown / table: serial — brand — model (omit empty segments). */
function assetPickerLabel(a: {
  serialNumber?: string;
  brand?: string;
  model?: string;
}) {
  const parts = [a.serialNumber, a.brand, a.model]
    .map((x) => (x ?? "").trim())
    .filter(Boolean);
  return parts.join(" - ") || "—";
}

function assetMatchesQuery(a: Asset, qLower: string) {
  if (!qLower) return true;
  return (
    assetPickerLabel(a).toLowerCase().includes(qLower) ||
    a.assetCode.toLowerCase().includes(qLower)
  );
}

function employeeMatchesQuery(p: Employee, qLower: string) {
  if (!qLower) return true;
  return (
    p.name.toLowerCase().includes(qLower) ||
    p.employeeCode.toLowerCase().includes(qLower) ||
    p._id.toLowerCase().includes(qLower)
  );
}

/** `YYYY-MM-DD` for `<input type="date" />`, aligned with UTC calendar day used by the API. */
function utcDateInputValue(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function SearchablePicker<T extends { _id: string }>({
  id,
  label,
  placeholder,
  searchPlaceholder,
  value,
  onValueChange,
  items,
  getItemLabel,
  itemMatchesQuery,
  required: requiredField,
}: {
  id: string;
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  value: string;
  onValueChange: (id: string) => void;
  items: T[];
  getItemLabel: (item: T) => string;
  itemMatchesQuery: (item: T, qLower: string) => boolean;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const qLower = query.trim().toLowerCase();
  const shown = items.filter((item) => itemMatchesQuery(item, qLower));
  const selected = items.find((x) => x._id === value);

  useEffect(() => {
    if (!open) return;
    function onDocPointerDown(e: PointerEvent) {
      if (rootRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onDocPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="space-y-2" ref={rootRef}>
      <Label htmlFor={`${id}-trigger`}>{label}</Label>
      {requiredField ? (
        <input
          type="hidden"
          name={id}
          value={value}
          readOnly
          required
          aria-hidden
        />
      ) : null}
      <div className="relative">
        <button
          type="button"
          id={`${id}-trigger`}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={cn(
            "border-input bg-background flex h-8 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-sm outline-none transition-colors",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
            !selected && "text-muted-foreground"
          )}
          onClick={() => {
            setOpen((o) => !o);
            setQuery("");
          }}
        >
          <span className="min-w-0 flex-1 truncate">
            {selected ? getItemLabel(selected) : placeholder}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground opacity-70" />
        </button>
        {open ? (
          <div
            className="bg-popover text-popover-foreground ring-foreground/10 absolute top-full z-[100] mt-1 flex max-h-72 w-full flex-col overflow-hidden rounded-lg shadow-md ring-1"
            role="listbox"
          >
            <Input
              autoFocus
              className="border-input h-8 rounded-none border-0 border-b px-2.5 text-sm shadow-none focus-visible:ring-0"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={`Search ${label.toLowerCase()}`}
            />
            <ul className="max-h-52 min-h-0 overflow-auto p-1">
              {shown.length === 0 ? (
                <li className="text-muted-foreground px-2 py-1.5 text-sm">
                  No matches
                </li>
              ) : (
                shown.map((item) => {
                  const itemLabel = getItemLabel(item);
                  const isSelected = item._id === value;
                  return (
                    <li key={item._id} role="none">
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={cn(
                          "hover:bg-accent hover:text-accent-foreground flex w-full rounded-md px-2 py-1.5 text-left text-sm outline-none",
                          isSelected && "bg-accent/60"
                        )}
                        onClick={() => {
                          onValueChange(item._id);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        {itemLabel}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function AssignmentsPage() {
  const user = useAuthUser();
  const canAssign =
    user?.role === "admin" || user?.role === "it_manager";

  const [rows, setRows] = useState<PopulatedAssignment[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [people, setPeople] = useState<Employee[]>([]);
  const [initialLoad, setInitialLoad] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignFormKey, setAssignFormKey] = useState(0);
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendRow, setExtendRow] = useState<PopulatedAssignment | null>(null);
  const [extendDueDate, setExtendDueDate] = useState("");
  const [form, setForm] = useState({
    assetId: "",
    employeeId: "",
    expectedReturnDate: "",
  });
  const [assetTypeFilter, setAssetTypeFilter] = useState("");

  function load() {
    return Promise.all([
      apiFetch<PopulatedAssignment[]>("/assignments"),
      apiFetch<Asset[]>("/assets"),
      apiFetch<Employee[]>("/employees"),
    ])
      .then(([a, ast, em]) => {
        setRows(a);
        setAssets(ast.filter((x) => x.status === "available"));
        setPeople(em);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }

  useEffect(() => {
    void load().finally(() => setInitialLoad(false));
  }, []);

  const availableTypeOptions = useMemo(() => {
    const set = new Set(assets.map((x) => x.type).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [assets]);

  const assetsForType = useMemo(() => {
    let list = assets;
    if (assetTypeFilter)
      list = list.filter((a) => a.type === assetTypeFilter);
    return list;
  }, [assets, assetTypeFilter]);

  const resolvedAssetId = useMemo(
    () =>
      form.assetId && assetsForType.some((a) => a._id === form.assetId)
        ? form.assetId
        : "",
    [form.assetId, assetsForType],
  );

  function resetAssignDialog() {
    setForm({ assetId: "", employeeId: "", expectedReturnDate: "" });
    setAssetTypeFilter("");
    setAssignFormKey((k) => k + 1);
  }

  async function assign(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, string> = {
        assetId: resolvedAssetId,
        employeeId: form.employeeId,
      };
      if (form.expectedReturnDate.trim()) {
        body.expectedReturnDate = form.expectedReturnDate.trim();
      }
      await apiFetch("/assignments", {
        method: "POST",
        body: JSON.stringify(body),
      });
      resetAssignDialog();
      setAssignOpen(false);
      toast.success("Assigned");
      load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Assign failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function returnItem(id: string) {
    setError(null);
    try {
      await apiFetch(`/assignments/${id}/return`, {
        method: "PATCH",
        body: JSON.stringify({}),
      });
      toast.success("Returned");
      load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Return failed";
      setError(msg);
      toast.error(msg);
    }
  }

  function openExtendDue(row: PopulatedAssignment) {
    setExtendRow(row);
    setExtendDueDate(utcDateInputValue(row.expectedReturnDate));
    setExtendOpen(true);
  }

  function resetExtendDialog() {
    setExtendRow(null);
    setExtendDueDate("");
  }

  async function submitExtendDue(e: React.FormEvent) {
    e.preventDefault();
    if (!extendRow) return;
    const trimmed = extendDueDate.trim();
    if (!trimmed) {
      toast.error("Choose a due date");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/assignments/${extendRow._id}/due-date`, {
        method: "PATCH",
        body: JSON.stringify({ expectedReturnDate: trimmed }),
      });
      resetExtendDialog();
      setExtendOpen(false);
      toast.success("Due date updated");
      load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Assignments</h1>
          <p className="text-muted-foreground">
            Move assets between people with a clear paper trail.
          </p>
        </div>
        {canAssign ? (
          <Button
            type="button"
            className="gap-2"
            onClick={() => setAssignOpen(true)}
          >
            <Plus className="size-4" />
            Assign asset
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="text-destructive text-sm font-medium">{error}</p>
      ) : null}

      <Card className="border-border/80 shadow-sm">
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {initialLoad ? (
            <PageLoading label="Loading assignments…" className="py-8" />
          ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>Person</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Due back</TableHead>
                <TableHead>Returned</TableHead>
                <TableHead>State</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r._id}>
                  <TableCell>
                    <div className="font-medium">
                      {assetPickerLabel(r.asset)}
                    </div>
                    <div className="font-mono text-muted-foreground text-xs">
                      {r.asset?.assetCode}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>{r.employee?.name}</div>
                    <div className="text-muted-foreground text-xs">
                      {r.employee?.employeeCode}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {new Date(r.assignedDate).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {r.expectedReturnDate
                      ? new Date(r.expectedReturnDate).toLocaleDateString()
                      : "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {r.returnDate
                      ? new Date(r.returnDate).toLocaleDateString()
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.active ? "default" : "outline"}>
                      {r.active ? "active" : "closed"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {r.active && canAssign ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openExtendDue(r)}
                        >
                          Extend due
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => returnItem(r._id)}
                        >
                          Return
                        </Button>
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={assignOpen}
        onOpenChange={(open) => {
          setAssignOpen(open);
          if (!open) resetAssignDialog();
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Assign asset</DialogTitle>
            <DialogDescription>
              Only assets in <strong>available</strong> status appear below.
              Returning marks the asset available again.
            </DialogDescription>
          </DialogHeader>
          <form key={assignFormKey} onSubmit={assign} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="assign-asset-type">Asset type</Label>
              <select
                id="assign-asset-type"
                className="border-input bg-background flex h-8 w-full rounded-lg border px-2.5 text-sm"
                value={assetTypeFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setAssetTypeFilter(next);
                  setForm((f) => {
                    if (!f.assetId) return f;
                    const narrowed = next
                      ? assets.filter((a) => a.type === next)
                      : assets;
                    return narrowed.some((a) => a._id === f.assetId)
                      ? f
                      : { ...f, assetId: "" };
                  });
                }}
              >
                <option value="">All types</option>
                {availableTypeOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <SearchablePicker
              id="assign-asset"
              label="Available asset"
              placeholder="Select…"
              searchPlaceholder="Search serial, brand, model, or code…"
              value={resolvedAssetId}
              onValueChange={(assetId) =>
                setForm((f) => ({ ...f, assetId }))
              }
              items={assetsForType}
              getItemLabel={(a) => assetPickerLabel(a)}
              itemMatchesQuery={assetMatchesQuery}
              required
            />
            <SearchablePicker
              id="assign-emp"
              label="Employee"
              placeholder="Select…"
              searchPlaceholder="Search name or employee ID…"
              value={form.employeeId}
              onValueChange={(employeeId) =>
                setForm((f) => ({ ...f, employeeId }))
              }
              items={people}
              getItemLabel={(p) => `${p.name} — ${p.employeeCode}`}
              itemMatchesQuery={employeeMatchesQuery}
              required
            />
            <div className="space-y-2">
              <Label htmlFor="assign-expected-return">Expected return (optional)</Label>
              <Input
                id="assign-expected-return"
                type="date"
                className="h-8"
                value={form.expectedReturnDate}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    expectedReturnDate: e.target.value,
                  }))
                }
              />
              <p className="text-muted-foreground text-xs">
                One reminder email is sent on this calendar day (UTC) while the assignment is still
                active, if the employee has an email.
              </p>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Assigning…" : "Assign now"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={extendOpen}
        onOpenChange={(open) => {
          setExtendOpen(open);
          if (!open) resetExtendDialog();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Extend due date</DialogTitle>
            <DialogDescription>
              Set a new planned return on or after the current due date (UTC
              calendar day). Reminder email scheduling resets for the new date.
            </DialogDescription>
          </DialogHeader>
          {extendRow ? (
            <form onSubmit={submitExtendDue} className="space-y-4">
              <div className="text-sm">
                <span className="text-muted-foreground">Asset: </span>
                <span className="font-medium">
                  {assetPickerLabel(extendRow.asset)}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · {extendRow.employee?.name}
                </span>
              </div>
              <div className="space-y-2">
                <Label htmlFor="extend-due-date">New due date</Label>
                <Input
                  id="extend-due-date"
                  type="date"
                  className="h-8"
                  required
                  value={extendDueDate}
                  onChange={(e) => setExtendDueDate(e.target.value)}
                />
                {!extendRow.expectedReturnDate ? (
                  <p className="text-muted-foreground text-xs">
                    No due date was set originally; choose one on or after the
                    assignment date ({new Date(extendRow.assignedDate).toLocaleDateString()}).
                  </p>
                ) : null}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExtendOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
