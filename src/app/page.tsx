"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  Package,
  UserCheck,
  Wrench,
  Download,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { apiFetch, apiDownload } from "@/lib/api";
import { useAuthUser } from "@/components/dashboard-shell";
import { PageLoading } from "@/components/page-loading";

type Summary = {
  totalAssets: number;
  assetsByStatus: Record<string, number>;
  assetsByType: { name: string; count: number }[];
  warranty: {
    expired: number;
    within30Days: number;
    within60Days: number;
    within90Days: number;
  };
  utilization: {
    assigned: number;
    assignable: number;
    utilizationRate: number;
  };
  purchaseTotal: number;
  assetsByDepartment: { department: string; assetCount: number }[];
};

function DashboardStat({
  title,
  value,
  hint,
  href,
  icon: Icon,
}: {
  title: string;
  value: number;
  hint: string;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <Link href={href}>
      <Card className="border-border/80 shadow-sm transition-colors hover:bg-muted/30">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground">
            {title}
          </CardTitle>
          <Icon className="size-4 text-primary" />
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-bold tracking-tight text-foreground">
            {value}
          </p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function DashboardPage() {
  const user = useAuthUser();
  const canExport =
    user?.role === "admin" ||
    user?.role === "it_manager" ||
    user?.role === "auditor";

  const [summary, setSummary] = useState<Summary | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setErr(null);
    apiFetch<Summary>("/reports/summary")
      .then(setSummary)
      .catch((e) =>
        setErr(e instanceof Error ? e.message : "Failed to load reports"),
      );
  }, [user]);

  const dashboardDataLoading =
    user === null || (summary === null && err === null);

  const total = summary?.totalAssets ?? 0;
  const assigned = summary?.assetsByStatus?.["assigned"] ?? 0;
  const available = summary?.assetsByStatus?.["available"] ?? 0;
  const inRepair = summary?.assetsByStatus?.["repair"] ?? 0;

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <header className="space-y-3">
        <p className="text-primary text-sm font-semibold uppercase tracking-wider">
          Operations overview
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          Asset control center
        </h1>
        <p className="text-muted-foreground max-w-2xl">
          Track laptops, monitors, and fleet hardware from procurement to
          retirement — aligned with Jeebly&apos;s internal IT standards.
        </p>
      </header>

      {err ? (
        <p className="text-destructive text-sm font-medium">{err}</p>
      ) : null}

      {dashboardDataLoading ? (
        <PageLoading label="Loading dashboard…" />
      ) : err ? null : (
        <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardStat
          title="Total assets"
          value={total}
          hint="All active records"
          href="/assets"
          icon={Package}
        />
        <DashboardStat
          title="Assigned"
          value={assigned}
          hint="In the field with people"
          href="/assets?status=assigned"
          icon={UserCheck}
        />
        <DashboardStat
          title="Available"
          value={available}
          hint="Ready to assign"
          href="/assets?status=available"
          icon={Package}
        />
        <DashboardStat
          title="In repair"
          value={inRepair}
          hint="Maintenance pipeline"
          href="/assets?status=repair"
          icon={Wrench}
        />
      </div>

      {summary ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">By asset type</CardTitle>
            </CardHeader>
            <CardContent className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.assetsByType.slice(0, 12)} margin={{ left: 4, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11 }}
                    interval={0}
                    angle={-28}
                    textAnchor="end"
                    height={70}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--border)",
                    }}
                  />
                  <Bar dataKey="count" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card className="border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Active assignments by department</CardTitle>
            </CardHeader>
            <CardContent className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.assetsByDepartment.slice(0, 10)}
                  layout="vertical"
                  margin={{ left: 8, right: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="department"
                    width={110}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--border)",
                    }}
                  />
                  <Bar dataKey="assetCount" fill="var(--color-chart-2)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {summary ? (
        <Card className="border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Warranty outlook</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-foreground font-semibold">
                {summary.warranty.expired}
              </span>{" "}
              expired
            </div>
            <div>
              <span className="text-foreground font-semibold">
                {summary.warranty.within30Days}
              </span>{" "}
              due in 30 days
            </div>
            <div>
              <span className="text-foreground font-semibold">
                {summary.warranty.within60Days}
              </span>{" "}
              due in 60 days
            </div>
            <div>
              <span className="text-foreground font-semibold">
                {summary.warranty.within90Days}
              </span>{" "}
              due in 90 days
            </div>
            <div>
              Utilization{" "}
              <span className="text-foreground font-semibold">
                {summary.utilization.utilizationRate}%
              </span>{" "}
              ({summary.utilization.assigned} / {summary.utilization.assignable}{" "}
              assignable)
            </div>
            <div>
              Purchase total (recorded){" "}
              <span className="text-foreground font-semibold">
                {summary.purchaseTotal.toLocaleString(undefined, {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: 0,
                })}
              </span>
            </div>
          </CardContent>
        </Card>
      ) : null}
        </>
      )}

      <div className="flex flex-wrap gap-3">
        <Link
          href="/assets"
          className={cn(
            buttonVariants({ variant: "default", size: "lg" }),
            "px-6 no-underline",
          )}
        >
          Add or view assets
        </Link>
        <Link
          href="/assignments"
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "px-6 no-underline",
          )}
        >
          Assignments
        </Link>
        <Link
          href="/employees"
          className={cn(
            buttonVariants({ variant: "secondary", size: "lg" }),
            "px-6 no-underline",
          )}
        >
          People directory
        </Link>
        {canExport ? (
          <>
            <button
              type="button"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "inline-flex gap-2 px-6",
              )}
              onClick={() =>
                apiDownload("/reports/export/assets", "assets.csv").catch(
                  (e) => toast.error(e instanceof Error ? e.message : "Export failed"),
                )
              }
            >
              <Download className="size-4" />
              Export assets CSV
            </button>
            <button
              type="button"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "inline-flex gap-2 px-6",
              )}
              onClick={() =>
                apiDownload("/reports/export/employees", "employees.csv").catch(
                  (e) => toast.error(e instanceof Error ? e.message : "Export failed"),
                )
              }
            >
              <Download className="size-4" />
              Export people CSV
            </button>
          </>
        ) : null}
        {user?.role === "admin" ? (
          <Link
            href="/settings/masters"
            className={cn(
              buttonVariants({ variant: "secondary", size: "lg" }),
              "px-6 no-underline",
            )}
          >
            Master data
          </Link>
        ) : null}
      </div>
    </div>
  );
}
