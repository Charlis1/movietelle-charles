import { BecomeAHostView } from "@/components/public/become-a-host-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "List your properties",
  description:
    "Property managers: create a host workspace and list units on the MovieTelle marketplace.",
};

export default function BecomeAHostPage() {
  return <BecomeAHostView />;
}
