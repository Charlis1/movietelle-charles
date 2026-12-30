import { PropertiesView } from "@/components/properties/properties-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Properties",
};

export default function HostPropertiesPage() {
  return <PropertiesView />;
}
