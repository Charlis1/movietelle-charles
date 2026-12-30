import { PaymentsView } from "@/components/payments/payments-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Payments",
};

export default function HostPaymentsPage() {
  return <PaymentsView />;
}
