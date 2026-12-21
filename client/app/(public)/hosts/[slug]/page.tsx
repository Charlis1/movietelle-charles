import { HostStorefront } from "@/components/public/host-storefront";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `${slug} · Host stays`,
    description: `Book stays hosted by ${slug} on MovieTelle.`,
  };
}

export default async function HostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <HostStorefront slug={slug} />;
}
