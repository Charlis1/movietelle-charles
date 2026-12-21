import { CheckInPageView } from "@/components/check-in/check-in-page-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Check-in",
};

export default function HostCheckInPage() {
  return <CheckInPageView />;
}
