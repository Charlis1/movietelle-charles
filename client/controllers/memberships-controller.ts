import {
  httpListHostMemberships,
  type HostMembership,
} from "@/services/http/memberships-api";

export type { HostMembership };

export function listHostMemberships(): Promise<HostMembership[]> {
  return httpListHostMemberships();
}
