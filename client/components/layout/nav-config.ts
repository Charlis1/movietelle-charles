import type { LucideIcon } from "lucide-react";
import {
  BedDouble,
  Building2,
  CalendarDays,
  CreditCard,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  Settings2,
  Users,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

const adminNavSectionsTemplate: NavSection[] = [
  {
    label: "Workspace",
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }],
  },
  {
    label: "Operations",
    items: [
      { href: "/reservations", label: "Reservations", icon: CalendarDays },
      { href: "/admin/check-in", label: "Check-in", icon: DoorOpen },
      { href: "/admin/check-out", label: "Check-out", icon: LogOut },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Portfolio",
    items: [
      { href: "/admin/properties", label: "Properties", icon: Building2 },
      { href: "/rooms", label: "Rooms", icon: BedDouble },
      { href: "/guests", label: "Guests", icon: Users },
      { href: "/payments", label: "Payments", icon: CreditCard },
    ],
  },
  {
    label: "System",
    items: [{ href: "/settings", label: "Settings", icon: Settings2 }],
  },
];

export const adminNavSections: NavSection[] = adminNavSectionsTemplate;

export function adminNavSectionsForBase(basePath: string): NavSection[] {
  const base = basePath.replace(/\/$/, "");
  return adminNavSectionsTemplate.map((section) => ({
    ...section,
    items: section.items.map((item) => ({
      ...item,
      href: `${base}${item.href}`,
    })),
  }));
}
