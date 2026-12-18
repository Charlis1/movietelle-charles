import { CheckOutView } from "@/components/check-out/check-out-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Check-out",
};

export default function CheckOutOperationsPage() {
  return <CheckOutView />;
}
