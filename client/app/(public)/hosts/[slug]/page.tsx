import { HostStorefront } from "@/components/public/host-storefront";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Host stays",
  description: "Book direct with a property manager on MovieTelle.",
};

export default function HostPage() {
  return <HostStorefront />;
}
