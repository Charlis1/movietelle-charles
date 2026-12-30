import { DashboardView } from "@/components/dashboard/dashboard-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Overview",
};

export default function HostDashboardPage() {
  return <DashboardView />;
}
