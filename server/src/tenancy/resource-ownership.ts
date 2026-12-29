import {
  deleteRoomBlockInOrganization as deleteRoomBlockRecord,
  findGuestOrganizationRow,
  insertRoomBlockInOrganization,
  paymentBelongsToOrganization as paymentInOrganization,
  reservationBelongsToOrganization as reservationInOrganization,
  roomBelongsToOrganization as roomInOrganization,
} from "../repositories/tenancy-resource-ownership.js";

export async function guestIsWritableInOrganization(
  guestId: string,
  organizationId: string,
): Promise<boolean> {
  const row = await findGuestOrganizationRow(guestId);
  if (!row) {
    return true;
  }
  return row.organization_id === organizationId;
}

export async function paymentBelongsToOrganization(
  paymentId: string,
  organizationId: string,
): Promise<boolean> {
  return paymentInOrganization(paymentId, organizationId);
}

export async function reservationBelongsToOrganization(
  reservationId: string,
  organizationId: string,
): Promise<boolean> {
  return reservationInOrganization(reservationId, organizationId);
}

export async function roomBelongsToOrganization(
  roomId: string,
  organizationId: string,
): Promise<boolean> {
  return roomInOrganization(roomId, organizationId);
}

export async function deleteRoomBlockInOrganization(input: {
  blockId: string;
  roomId: string;
  organizationId: string;
}): Promise<boolean> {
  return deleteRoomBlockRecord(input);
}

export type CreateRoomBlockResult =
  | { kind: "created"; id: string }
  | { kind: "room_not_found" }
  | { kind: "overlap" };

export async function createRoomBlockInOrganization(input: {
  roomId: string;
  organizationId: string;
  from: string;
  to: string;
  reason: string;
}): Promise<CreateRoomBlockResult> {
  const result = await insertRoomBlockInOrganization(input);
  if (!result.roomFound) {
    return { kind: "room_not_found" };
  }
  if (!result.inserted) {
    return { kind: "overlap" };
  }
  return { kind: "created", id: result.id };
}
