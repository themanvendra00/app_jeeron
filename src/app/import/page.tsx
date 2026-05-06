"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiUploadMultipart } from "@/lib/api";
import { useAuthUser } from "@/components/dashboard-shell";
import { PageLoading } from "@/components/page-loading";
import { cn } from "@/lib/utils";

type ImportResult = {
  employeesCreated: number;
  employeesUpdated: number;
  assetsCreated: number;
  assetsUpdated: number;
  assignmentsCreated: number;
  assignmentsRemoved: number;
  serialsSkipped: number;
  rowErrors: Array<{ sheet: string; row: number; reason: string }>;
};

export default function ImportPage() {
  const user = useAuthUser();
  const canImport =
    user?.role === "admin" || user?.role === "it_manager";

  const [file, setFile] = useState<File | null>(null);
  const [sheetName, setSheetName] = useState("AllotmentDetails");
  const [overwriteEmployees, setOverwriteEmployees] = useState(false);
  const [replaceHistory, setReplaceHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const fileLabel = useMemo(
    () => (file ? file.name : "No file selected"),
    [file],
  );

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageLoading label="Checking access…" className="py-16" />
      </div>
    );
  }

  if (!canImport) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <h1 className="text-xl font-semibold">Import unavailable</h1>
        <p className="text-muted-foreground mt-2">
          Spreadsheet imports are limited to admins and IT managers.
        </p>
        <Link
          href="/assets"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-6")}
        >
          Back to assets
        </Link>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error("Choose an .xlsx file first.");
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("sheetName", sheetName.trim() || "AllotmentDetails");
      fd.append(
        "overwriteExistingEmployees",
        overwriteEmployees ? "true" : "false",
      );
      fd.append(
        "replaceExistingAssignmentHistory",
        replaceHistory ? "true" : "false",
      );
      const summary = await apiUploadMultipart<ImportResult>(
        "/import/allotments",
        fd,
      );
      setResult(summary);
      toast.success(
        `Import finished: ${summary.assignmentsCreated} assignments created.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Import failed";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-16">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Import allotments</h1>
        <p className="text-muted-foreground mt-1">
          Upload the <strong>AllotmentDetails</strong> sheet from your master
          workbook. Employees and assets are matched or created by ID and serial
          number; repeat serials produce an allotment timeline.
        </p>
      </div>

      <Card className="border-border/80 shadow-sm">
        <CardHeader>
          <CardTitle>Upload</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="wb">Excel file (.xlsx)</Label>
              <Input
                id="wb"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) =>
                  setFile(e.target.files?.[0] ?? null)
                }
              />
              <p className="text-muted-foreground text-xs">{fileLabel}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sheet">Worksheet tab name</Label>
              <Input
                id="sheet"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                placeholder="AllotmentDetails"
              />
            </div>
            <div className="flex flex-col gap-4 sm:flex-row">
              <label className="flex cursor-pointer items-start gap-2 text-sm leading-snug">
                <input
                  type="checkbox"
                  className="border-input accent-primary mt-0.5 size-4 shrink-0 rounded border"
                  checked={overwriteEmployees}
                  onChange={(e) =>
                    setOverwriteEmployees(e.target.checked)
                  }
                />
                Overwrite employee name / dept / designation when Employee ID matches
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-sm leading-snug">
                <input
                  type="checkbox"
                  className="border-input accent-primary mt-0.5 size-4 shrink-0 rounded border"
                  checked={replaceHistory}
                  onChange={(e) => setReplaceHistory(e.target.checked)}
                />
                Replace existing assignment history for serials already in AMS
              </label>
            </div>
            <Button type="submit" disabled={busy}>
              {busy ? "Importing…" : "Run import"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {result ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <ul className="text-muted-foreground list-inside list-disc text-sm space-y-1">
              <li>Employees created: {result.employeesCreated}</li>
              <li>Employees updated: {result.employeesUpdated}</li>
              <li>Assets created: {result.assetsCreated}</li>
              <li>Assets updated: {result.assetsUpdated}</li>
              <li>Assignments created: {result.assignmentsCreated}</li>
              <li>Assignments removed (replaced): {result.assignmentsRemoved}</li>
              <li>Serial groups skipped: {result.serialsSkipped}</li>
            </ul>

            {result.rowErrors?.length ? (
              <div>
                <p className="mb-2 text-sm font-medium text-destructive">
                  Rows needing attention ({result.rowErrors.length})
                </p>
                <div className="max-h-64 overflow-y-auto rounded-md border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sheet</TableHead>
                        <TableHead>Row</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.rowErrors.map((er, idx) => (
                        <TableRow key={`${er.sheet}-${er.row}-${idx}`}>
                          <TableCell>{er.sheet}</TableCell>
                          <TableCell>{er.row}</TableCell>
                          <TableCell className="max-w-xl text-muted-foreground">
                            {er.reason}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <p className="text-muted-foreground text-sm">
        <Link href="/assets" className="text-primary font-medium underline">
          View inventory
        </Link>{" "}
        — use the timeline icon beside an asset for allotment history.
      </p>
    </div>
  );
}
