import Link from "next/link";
import type { ReactNode } from "react";
import { StudentBreadcrumb, type StudentBreadcrumbItem } from "@/components/student-breadcrumb";
import type { Membership } from "@/lib/dashboard-mock";
import { StudentHeaderActions } from "@/components/student-header-actions";
import styles from "./student-topbar.module.css";

export function StudentTopbar({ membership, breadcrumbs, children, backToDashboard = false }: { membership: Membership; breadcrumbs?: readonly StudentBreadcrumbItem[]; children?: ReactNode; backToDashboard?: boolean }) {
  return <header className={styles.topbar}>{breadcrumbs?.length ? <StudentBreadcrumb items={breadcrumbs} /> : children ?? (backToDashboard ? <Link href={`/dashboard?membership=${membership}`}>← Dashboard</Link> : null)}<StudentHeaderActions membership={membership} /></header>;
}
