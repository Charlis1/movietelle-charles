import {
  isPlatformOnlyDeskPathname,
  isStaffWorkspacePathname,
  parseHostSlugFromPathname,
} from "@/lib/host-desk-path";

export { isPlatformOnlyDeskPathname };

export function hostSlugFromPathname(pathname: string): string | null {
  return parseHostSlugFromPathname(pathname);
}

export function publicSiteBase(pathname: string): string {
  const slug = hostSlugFromPathname(pathname);
  return slug ? `/hosts/${encodeURIComponent(slug)}` : "";
}

export function isStaffWorkspacePath(pathname: string): boolean {
  return isStaffWorkspacePathname(pathname);
}
