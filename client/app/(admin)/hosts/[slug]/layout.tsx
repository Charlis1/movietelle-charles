/**
 * AdminShell already derives the active host slug from `usePathname()` and
 * provides `OrganizationScopeProvider`. Avoiding a second nested
 * `OrganizationScopeProvider` here prevents `<Suspense>` transitions from
 * transiently clearing the module-level `X-Organization-Slug` override.
 */
export default function AdminHostSlugLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
