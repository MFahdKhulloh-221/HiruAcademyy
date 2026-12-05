import Link from "next/link";

export type StudentBreadcrumbItem = { label: string; href?: string; onSelect?: () => void; disabled?: boolean };

export function StudentBreadcrumb({ items }: { items: readonly StudentBreadcrumbItem[] }) {
  return (
    <nav className="student-breadcrumb" aria-label="Breadcrumb">
      <ol>
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`}>
            {index > 0 && <span aria-hidden="true">›</span>}
            <span aria-current={index === items.length - 1 ? "page" : undefined}>
              {index === items.length - 1 ? item.label : item.onSelect ? <button type="button" onClick={item.onSelect} disabled={item.disabled}>{item.label}</button> : item.href ? <Link href={item.href}>{item.label}</Link> : item.label}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
