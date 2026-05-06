"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { Toaster } from "sonner";
import {
  LayoutDashboard,
  Package,
  Users,
  ArrowLeftRight,
  LogOut,
  Settings,
  Upload,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { apiFetch, getStoredToken, setStoredToken } from "@/lib/api";

export type AuthUser = {
  userId: string;
  email: string;
  name: string;
  role: string;
};

const AuthContext = createContext<AuthUser | null>(null);

export function useAuthUser() {
  return useContext(AuthContext);
}

const nav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/assets", label: "Assets", icon: Package },
  { href: "/employees", label: "People", icon: Users },
  { href: "/assignments", label: "Assignments", icon: ArrowLeftRight },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    if (pathname === "/login") return;
    const t = getStoredToken();
    if (!t) {
      router.replace("/login");
      return;
    }
    apiFetch<AuthUser>("/auth/me")
      .then(setUser)
      .catch(() => {
        setStoredToken(null);
        router.replace("/login");
      });
  }, [router, pathname]);

  function logout() {
    setStoredToken(null);
    router.replace("/login");
  }

  if (pathname === "/login") {
    return (
      <>
        {children}
        <Toaster richColors position="top-center" />
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col border-r border-border bg-sidebar px-4 py-6 shadow-sm">
        <BrandMark className="mb-8 shrink-0 px-1" />
        <nav className="flex shrink-0 flex-col gap-1">
          {nav.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-4 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4 opacity-80" />
                {label}
              </Link>
            );
          })}
          {(user?.role === "admin" || user?.role === "it_manager") && (
            <Link
              href="/import"
              className={cn(
                "mt-1 flex items-center gap-3 rounded-md px-4 py-2.5 text-sm font-medium transition-colors",
                pathname === "/import" || pathname.startsWith("/import/")
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
              )}
            >
              <Upload className="size-4 opacity-80" />
              Import
            </Link>
          )}
          {user?.role === "admin" ? (
            <Link
              href="/settings/masters"
              className={cn(
                "mt-1 flex items-center gap-3 rounded-md px-4 py-2.5 text-sm font-medium transition-colors",
                pathname.startsWith("/settings")
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
              )}
            >
              <Settings className="size-4 opacity-80" />
              Master data
            </Link>
          ) : null}
        </nav>
        <div className="mt-auto flex shrink-0 flex-col pt-6">
          <Separator className="mb-6 bg-sidebar-border" />
          <div className="space-y-3 px-1">
            {user ? (
              <p className="text-xs font-medium text-muted-foreground">
                Signed in as{" "}
                <span className="text-foreground">{user.name}</span>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Loading…</p>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center gap-2"
              onClick={logout}
            >
              <LogOut className="size-3.5" />
              Log out
            </Button>
          </div>
        </div>
      </aside>
      <div className="flex flex-1 flex-col pl-64">
        <main className="flex-1 px-8 py-10">
          <AuthContext.Provider value={user}>{children}</AuthContext.Provider>
        </main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}
