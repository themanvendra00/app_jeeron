"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Pencil, Plus, Trash2, History } from "lucide-react";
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

type AssetRow = {
  _id: string;
  assetCode: string;
  name: string;
  type: string;
  typeId?: string | null;
  serialNumber: string;
  status: string;
  brand?: string;
  model?: string;
  location?: string;
  notes?: string;
  purchaseDate?: string;
  purchaseCost?: number;
  vendor?: string;
  warrantyExpiry?: string;
  assetTag?: string;
  specifications?: Record<string, string>;
};

type AssignmentHistoryRow = {
  _id: string;
  assignedDate: string;
  returnDate: string | null;
  active: boolean;
  notes?: string;
  employee: {
    _id?: string;
    employeeCode: string;
    name: string;
    email?: string;
  };
};

type AssetTypeRow = {
  _id: string;
  code: string;
  name: string;
  isActive: boolean;
};

const statuses = ["available", "assigned", "repair", "retired"] as const;

const statusVariant = (s: string) => {
  if (s === "available") return "outline" as const;
  if (s === "assigned") return "default" as const;
  if (s === "repair") return "secondary" as const;
  return "destructive" as const;
};

function isoDateOnly(v?: string | Date | null) {
  if (!v) return "";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/** Keys aligned with workbook import columns / ` Asset.specifications`. */
const HARDWARE_SPEC_FIELDS: readonly { key: string; label: string }[] = [
  { key: "Processor", label: "Processor" },
  { key: "RAM Size", label: "RAM size" },
  { key: "RAM Type", label: "RAM type" },
  { key: "SSD Size", label: "SSD size" },
  { key: "SSD Type", label: "SSD type" },
  { key: "Charger Brand", label: "Charger brand" },
  { key: "Charger Model No.", label: "Charger model no." },
  { key: "LAN Connector", label: "LAN connector" },
  { key: "Status", label: "Hardware status" },
  { key: "Form Signed?", label: "Form signed?" },
];

const HARDWARE_SPEC_KEY_SET = new Set(
  HARDWARE_SPEC_FIELDS.map((f) => f.key),
);

function emptyHardwareDetails(): Record<string, string> {
  return Object.fromEntries(
    HARDWARE_SPEC_FIELDS.map(({ key }) => [key, ""]),
  );
}

function specsToHardwareDetails(specs?: Record<string, string> | null) {
  const d = emptyHardwareDetails();
  if (!specs) return d;
  for (const { key } of HARDWARE_SPEC_FIELDS) {
    const v = specs[key];
    if (v !== undefined && String(v).trim() !== "") d[key] = String(v).trim();
  }
  return d;
}

/** Table / history: "brand - model" with sensible fallbacks. */
function brandModelLabel(brand?: string, model?: string) {
  const b = (brand ?? "").trim();
  const m = (model ?? "").trim();
  if (b && m) return `${b} - ${m}`;
  if (b) return b;
  if (m) return m;
  return "—";
}

/** Persisted `name` for API — mirrors brand/model display, falls back to serial. */
function derivedAssetName(
  brand: string,
  model: string,
  serialNumber: string,
) {
  const b = brand.trim();
  const m = model.trim();
  const sn = serialNumber.trim();
  if (b && m) return `${b} - ${m}`;
  if (b) return b;
  if (m) return m;
  if (sn) return sn;
  return "Asset";
}

/**
 * Persist standard hardware fields plus any non-standard keys already on the asset.
 * Omitting empty standard keys removes them from specs on save.
 */
function compileSpecificationsPayload(
  existing: AssetRow | undefined,
  hardwareDetails: Record<string, string>,
): Record<string, string> {
  const prev = existing?.specifications ?? {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(prev)) {
    if (!HARDWARE_SPEC_KEY_SET.has(k) && String(v ?? "").trim() !== "") {
      out[k] = String(v).trim();
    }
  }
  for (const { key } of HARDWARE_SPEC_FIELDS) {
    const t = hardwareDetails[key]?.trim();
    if (t) out[key] = t;
  }
  return out;
}

type AssetFormState = {
  type: string;
  typeId: string;
  serialNumber: string;
  brand: string;
  model: string;
  status: string;
  location: string;
  assetTag: string;
  vendor: string;
  notes: string;
  purchaseDate: string;
  purchaseCost: string;
  warrantyExpiry: string;
  hardwareDetails: Record<string, string>;
};

const emptyForm: AssetFormState = {
  type: "",
  typeId: "",
  serialNumber: "",
  brand: "",
  model: "",
  status: "available",
  location: "",
  assetTag: "",
  vendor: "",
  notes: "",
  purchaseDate: "",
  purchaseCost: "",
  warrantyExpiry: "",
  hardwareDetails: emptyHardwareDetails(),
};

export default function AssetsPage() {
  return (
    <Suspense
      fallback={
        <PageLoading label="Loading assets…" className="py-8" />
      }
    >
      <AssetsPageInner />
    </Suspense>
  );
}

function AssetsPageInner() {
  const user = useAuthUser();
  const canMutate = user?.role === "admin" || user?.role === "it_manager";
  const searchParams = useSearchParams();
  const statusFilter = searchParams.get("status");

  const [rows, setRows] = useState<AssetRow[]>([]);
  const [types, setTypes] = useState<AssetTypeRow[]>([]);
  const [initialLoad, setInitialLoad] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AssetRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyAsset, setHistoryAsset] = useState<AssetRow | null>(null);
  const [historyRows, setHistoryRows] = useState<AssignmentHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [serialSearch, setSerialSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const load = useCallback(() => {
    return Promise.all([
      apiFetch<AssetRow[]>("/assets"),
      apiFetch<AssetTypeRow[]>("/asset-types?activeOnly=true").catch(() => []),
    ])
      .then(([assets, t]) => {
        setRows(assets);
        setTypes(t);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Load failed"),
      );
  }, []);

  useEffect(() => {
    void load().finally(() => setInitialLoad(false));
  }, [load]);

  const typeFilterOptions = useMemo(() => {
    const set = new Set(rows.map((r) => r.type).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const visibleRows = useMemo(() => {
    let out = rows;
    if (statusFilter) out = out.filter((a) => a.status === statusFilter);
    if (typeFilter) out = out.filter((a) => a.type === typeFilter);
    const q = serialSearch.trim().toLowerCase();
    if (q)
      out = out.filter((a) =>
        a.serialNumber.toLowerCase().includes(q),
      );
    return out;
  }, [rows, statusFilter, typeFilter, serialSearch]);

  function openCreate() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      hardwareDetails: emptyHardwareDetails(),
    });
    setDialogOpen(true);
  }

  function openEdit(row: AssetRow) {
    setEditingId(row._id);
    setForm({
      type: row.type,
      typeId: row.typeId ? String(row.typeId) : "",
      serialNumber: row.serialNumber,
      brand: row.brand ?? "",
      model: row.model ?? "",
      status: row.status,
      location: row.location ?? "",
      assetTag: row.assetTag ?? "",
      vendor: row.vendor ?? "",
      notes: row.notes ?? "",
      purchaseDate: isoDateOnly(row.purchaseDate),
      purchaseCost:
        row.purchaseCost !== undefined && row.purchaseCost !== null
          ? String(row.purchaseCost)
          : "",
      warrantyExpiry: isoDateOnly(row.warrantyExpiry),
      hardwareDetails: specsToHardwareDetails(row.specifications),
    });
    setDialogOpen(true);
  }

  function pickType(typeId: string) {
    const t = types.find((x) => x._id === typeId);
    setForm((f) => ({
      ...f,
      typeId,
      type: t ? t.name : "",
    }));
  }

  async function saveAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!form.type.trim()) {
      toast.error(
        types.length
          ? "Select an asset type."
          : "No asset types are configured; add types before registering assets.",
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        name: derivedAssetName(form.brand, form.model, form.serialNumber),
        type: form.type.trim(),
        serialNumber: form.serialNumber.trim(),
        brand: form.brand.trim() || undefined,
        model: form.model.trim() || undefined,
        location: form.location.trim() || undefined,
        assetTag: form.assetTag.trim() || undefined,
        vendor: form.vendor.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      if (form.typeId) body.typeId = form.typeId;
      if (form.purchaseDate) body.purchaseDate = form.purchaseDate;
      if (form.warrantyExpiry) body.warrantyExpiry = form.warrantyExpiry;
      if (form.purchaseCost.trim()) {
        body.purchaseCost = Number(form.purchaseCost);
      }

      const existingRow = editingId
        ? rows.find((x) => x._id === editingId)
        : undefined;
      const specsPayload = compileSpecificationsPayload(
        existingRow,
        form.hardwareDetails,
      );
      if (Object.keys(specsPayload).length > 0) {
        body.specifications = specsPayload;
      } else if (editingId) {
        body.specifications = {};
      }

      if (editingId) {
        body.status = form.status;
        await apiFetch(`/assets/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        toast.success("Asset updated");
      } else {
        await apiFetch("/assets", {
          method: "POST",
          body: JSON.stringify(body),
        });
        toast.success("Asset created");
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

  async function openAllotmentHistory(row: AssetRow) {
    setHistoryAsset(row);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await apiFetch<AssignmentHistoryRow[]>(
        `/assignments/asset/${row._id}`,
      );
      setHistoryRows(list);
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : "Failed to load history");
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/assets/${deleteTarget._id}`, { method: "DELETE" });
      toast.success("Asset archived");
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
          <h1 className="text-3xl font-bold text-foreground">Assets</h1>
          <p className="text-muted-foreground">
            Register hardware with unique serial numbers — codes are generated as{" "}
            <span className="font-mono text-foreground/90">JB-AMS-…</span>
          </p>
        </div>
        {canMutate ? (
          <Button type="button" onClick={openCreate} className="gap-2">
            <Plus className="size-4" />
            Add asset
          </Button>
        ) : null}
      </div>

      {statusFilter ? (
        <div className="bg-muted/50 text-muted-foreground flex flex-wrap items-center gap-3 rounded-md border border-border px-4 py-3 text-sm">
          <span>
            Filtered by status:{" "}
            <strong className="text-foreground">{statusFilter}</strong>
          </span>
          <Link href="/assets" className="text-primary font-medium underline">
            Clear filter
          </Link>
        </div>
      ) : null}

      <Card className="border-border/80 shadow-sm">
        <CardHeader>
          <CardTitle>Inventory</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {initialLoad ? (
            <PageLoading label="Loading inventory…" className="py-8" />
          ) : (
            <>
          {error && !dialogOpen ? (
            <p className="mb-4 text-sm text-destructive">{error}</p>
          ) : null}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="space-y-1.5 sm:min-w-[200px]">
              <Label htmlFor="inv-serial-search" className="text-muted-foreground text-xs">
                Search serial
              </Label>
              <Input
                id="inv-serial-search"
                placeholder="Serial number…"
                value={serialSearch}
                onChange={(e) => setSerialSearch(e.target.value)}
                className="h-8"
              />
            </div>
            <div className="space-y-1.5 sm:min-w-[180px]">
              <Label htmlFor="inv-type-filter" className="text-muted-foreground text-xs">
                Asset type
              </Label>
              <select
                id="inv-type-filter"
                className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="">All types</option>
                {typeFilterOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Brand / model</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Serial</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((a) => (
                <TableRow key={a._id}>
                  <TableCell className="font-mono text-xs">
                    {a.assetCode}
                  </TableCell>
                  <TableCell className="font-medium">
                    {brandModelLabel(a.brand, a.model)}
                  </TableCell>
                  <TableCell>{a.type}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {a.serialNumber}
                  </TableCell>
                  <TableCell>
                    <Link href={`/assets?status=${encodeURIComponent(a.status)}`}>
                      <Badge variant={statusVariant(a.status)} className="cursor-pointer">
                        {a.status}
                      </Badge>
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {a.location ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Allotment history for ${brandModelLabel(a.brand, a.model)}`}
                        onClick={() => void openAllotmentHistory(a)}
                      >
                        <History className="size-4" />
                      </Button>
                      {canMutate ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${brandModelLabel(a.brand, a.model)}`}
                            onClick={() => openEdit(a)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${brandModelLabel(a.brand, a.model)}`}
                            onClick={() => setDeleteTarget(a)}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {visibleRows.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {rows.length === 0 ? (
                <>
                  No assets yet.{" "}
                  {canMutate
                    ? "Add your first record to get started."
                    : "Contact IT to register hardware."}
                </>
              ) : (
                "No assets match the current filters. Adjust search, type, or status."
              )}
            </p>
          ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit asset" : "Add asset"}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? "Update details; serial number and asset code stay fixed for audit consistency."
                : "Serial numbers must be unique across the organization."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveAsset} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="a-type">Asset type</Label>
                {types.length ? (
                  <select
                    id="a-type"
                    className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
                    value={form.typeId}
                    onChange={(e) => pickType(e.target.value)}
                  >
                    <option value="">Select asset type…</option>
                    {types.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    No asset types are configured yet. Ask an administrator to add
                    types before registering assets.
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-serial">Serial number</Label>
                <Input
                  id="a-serial"
                  value={form.serialNumber}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, serialNumber: e.target.value }))
                  }
                  required
                  disabled={!!editingId}
                  className={editingId ? "opacity-70" : ""}
                />
              </div>
              {editingId ? (
                <div className="space-y-2">
                  <Label htmlFor="a-status">Status</Label>
                  <select
                    id="a-status"
                    className="border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm"
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value }))
                    }
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="a-brand">Brand</Label>
                <Input
                  id="a-brand"
                  value={form.brand}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, brand: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-model">Model</Label>
                <Input
                  id="a-model"
                  value={form.model}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, model: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-tag">Asset tag</Label>
                <Input
                  id="a-tag"
                  value={form.assetTag}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, assetTag: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-loc">Location</Label>
                <Input
                  id="a-loc"
                  value={form.location}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, location: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-vendor">Vendor</Label>
                <Input
                  id="a-vendor"
                  value={form.vendor}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, vendor: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-purchase">Purchase date</Label>
                <Input
                  id="a-purchase"
                  type="date"
                  value={form.purchaseDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, purchaseDate: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-cost">Purchase cost</Label>
                <Input
                  id="a-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.purchaseCost}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, purchaseCost: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-warranty">Warranty expiry</Label>
                <Input
                  id="a-warranty"
                  type="date"
                  value={form.warrantyExpiry}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, warrantyExpiry: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="a-notes">Notes</Label>
                <Input
                  id="a-notes"
                  value={form.notes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, notes: e.target.value }))
                  }
                />
              </div>
              <div className="border-border mt-2 space-y-3 border-t pt-5 sm:col-span-2">
                <div>
                  <p className="text-foreground text-sm font-medium">
                    Hardware details
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Optional fields — same labels as workbook imports (
                    <span className="font-mono">specifications</span>).
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {HARDWARE_SPEC_FIELDS.map(({ key, label }, i) => (
                    <div key={key} className="space-y-2">
                      <Label htmlFor={`a-hw-${i}`}>{label}</Label>
                      <Input
                        id={`a-hw-${i}`}
                        value={form.hardwareDetails[key] ?? ""}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            hardwareDetails: {
                              ...f.hardwareDetails,
                              [key]: e.target.value,
                            },
                          }))
                        }
                        placeholder="—"
                      />
                    </div>
                  ))}
                </div>
              </div>
              {editingId
                ? (() => {
                    const row = rows.find((x) => x._id === editingId);
                    const specs = row?.specifications;
                    const extra = specs
                      ? Object.entries(specs).filter(
                          ([k]) => !HARDWARE_SPEC_KEY_SET.has(k),
                        )
                      : [];
                    if (extra.length === 0) return null;
                    return (
                      <div className="space-y-2 sm:col-span-2">
                        <p className="text-muted-foreground text-sm font-medium">
                          Other imported fields
                        </p>
                        <dl className="bg-muted/40 grid gap-2 rounded-lg border border-border px-4 py-3 text-sm">
                          {extra.map(([k, v]) => (
                            <div
                              key={k}
                              className="grid gap-0.5 sm:grid-cols-[1fr_2fr]"
                            >
                              <dt className="font-medium text-foreground/90">
                                {k}
                              </dt>
                              <dd className="text-muted-foreground break-all">
                                {v}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <p className="text-muted-foreground text-xs">
                          These keys aren&apos;t in the standard hardware form —
                          preserved on save alongside the fields above.
                        </p>
                      </div>
                    );
                  })()
                : null}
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
                {saving ? "Saving…" : editingId ? "Save changes" : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={historyOpen}
        onOpenChange={(o) => {
          setHistoryOpen(o);
          if (!o) setHistoryAsset(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Allotment history</DialogTitle>
            <DialogDescription>
              {historyAsset ? (
                <>
                  <span className="font-mono text-foreground/90">
                    {historyAsset.assetCode}
                  </span>
                  {" — "}
                  {brandModelLabel(historyAsset.brand, historyAsset.model)}{" "}
                  ({historyAsset.serialNumber})
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          {historyLoading ? (
            <p className="text-muted-foreground text-sm">Loading…</p>
          ) : null}
          {historyError ? (
            <p className="text-destructive text-sm">{historyError}</p>
          ) : null}
          {!historyLoading && !historyError ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Assigned</TableHead>
                    <TableHead>Returned</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyRows.map((h) => (
                    <TableRow key={h._id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {new Date(h.assignedDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {h.returnDate
                          ? new Date(h.returnDate).toLocaleDateString()
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{h.employee.name}</div>
                        <div className="font-mono text-muted-foreground text-xs">
                          {h.employee.employeeCode}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {h.employee.email ?? "—"}
                      </TableCell>
                      <TableCell>
                        {h.active ? (
                          <Badge>Active</Badge>
                        ) : (
                          <Badge variant="outline">Past</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {historyRows.length === 0 ? (
                <p className="mt-4 text-muted-foreground text-sm">
                  No assignment records yet.
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setHistoryOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent showClose={false} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Archive this asset?</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `${deleteTarget.assetCode} — ${brandModelLabel(deleteTarget.brand, deleteTarget.model)} will be soft-deleted and hidden from default lists.`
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
