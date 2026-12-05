import type { ReactNode } from "react";
import { StudentTopbar } from "@/components/student-topbar";
import type { StudentBreadcrumbItem } from "@/components/student-breadcrumb";
import { StudentNavigation } from "@/components/student-navigation";
import type { Membership } from "@/lib/dashboard-mock";

export function JourneyShell({ membership, breadcrumbs, children }: { membership: Membership; breadcrumbs?: StudentBreadcrumbItem[]; children: ReactNode }) {
  return (
    <div className="journey-shell student-shell">
      <StudentNavigation membership={membership} />
      <div className="journey-main"><StudentTopbar membership={membership} breadcrumbs={breadcrumbs} backToDashboard /><main className="journey-content">{children}</main></div>
    </div>
  );
}
