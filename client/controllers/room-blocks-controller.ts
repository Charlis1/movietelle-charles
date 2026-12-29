import {
  httpCreateRoomBlock,
  httpRemoveRoomBlock,
} from "@/services/repositories/admin-resources-api";
import type { RoomBlock } from "@/types/domain";

export function createRoomBlock(block: Omit<RoomBlock, "id">) {
  return httpCreateRoomBlock(block);
}

export function removeRoomBlock(block: RoomBlock) {
  return httpRemoveRoomBlock(block);
}
