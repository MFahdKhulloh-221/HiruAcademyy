"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AdminEditorNavigation } from "@/components/admin-editor-navigation";
import { AdminBreadcrumb, type AdminBreadcrumbItem } from "@/components/admin-primitives";
import { AdminNavigation } from "@/components/admin-navigation";
import "@/app/admin/admin.css";

export function AdminShell({ children, current, hideTopbar = false, breadcrumbs }: { children: ReactNode; current: string; hideTopbar?: boolean; breadcrumbs?: readonly AdminBreadcrumbItem[] }) {
  const pathname = usePathname();
  const items = breadcrumbs ?? (pathname === "/admin/bank-soal/baru" ? [{ label: "Admin", href: "/admin" }, { label: "Bank Soal", href: "/admin/bank-soal" }, { label: "Kelola Soal" }] : undefined);
  return (
    <AdminEditorNavigation><div className="admin-shell">
      <AdminNavigation current={current} />
      <div className="admin-main">
        {(!hideTopbar || items?.length) ? <header className="admin-topbar">{items?.length ? <AdminBreadcrumb items={items} /> : <strong>Admin Console</strong>}</header> : null}
        {children}
      </div>
    </div></AdminEditorNavigation>
  );
}
