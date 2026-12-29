import {
  httpListHostMemberships,
  type HostMembership,
} from "@/services/repositories/memberships-api";

export type { HostMembership };

export function listHostMemberships(): Promise<HostMembership[]> {
  return httpListHostMemberships();
}
