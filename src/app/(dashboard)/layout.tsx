import { Suspense } from "react";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { requireCurrentUser } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/db";

async function AuthenticatedDashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireCurrentUser();
  const demoMode = isDemoMode();
  return (
    <SidebarNav user={user} demoMode={demoMode}>
      {children}
    </SidebarNav>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading workspace...
        </div>
      }
    >
      <AuthenticatedDashboardShell>{children}</AuthenticatedDashboardShell>
    </Suspense>
  );
}
