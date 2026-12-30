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
    items: [
      { href: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        href: "/admin/reservations",
        label: "Reservations",
        icon: CalendarDays,
      },
      { href: "/admin/check-in", label: "Check-in", icon: DoorOpen },
      { href: "/admin/check-out", label: "Check-out", icon: LogOut },
      { href: "/admin/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Portfolio",
    items: [
      { href: "/admin/properties", label: "Properties", icon: Building2 },
      { href: "/admin/rooms", label: "Rooms", icon: BedDouble },
      { href: "/admin/guests", label: "Guests", icon: Users },
      { href: "/admin/payments", label: "Payments", icon: CreditCard },
    ],
  },
  {
    label: "System",
    items: [{ href: "/admin/settings", label: "Settings", icon: Settings2 }],
  },
];

export const adminNavSections: NavSection[] = adminNavSectionsTemplate;

export function adminNavSectionsForBase(_basePath?: string): NavSection[] {
  return adminNavSectionsTemplate;
}
