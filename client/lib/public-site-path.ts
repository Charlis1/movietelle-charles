import {
  isStaffWorkspacePathname,
  parseHostSlugFromPathname,
} from "@/lib/host-desk-path";

export function hostSlugFromPathname(pathname: string): string | null {
  return parseHostSlugFromPathname(pathname);
}

export function publicSiteBase(pathname: string): string {
  const slug = hostSlugFromPathname(pathname);
  return slug ? `/hosts/${slug}` : "";
}

export function isStaffWorkspacePath(pathname: string): boolean {
  return isStaffWorkspacePathname(pathname);
}
