export type Identified = {
  id: string;
};

export interface AppData {
  properties: Identified[];
  roomTypes: Identified[];
  rooms: Identified[];
  guests: Identified[];
  registrations: Identified[];
  reservations: Identified[];
  payments: Identified[];
  checkIns: Identified[];
  checkOuts: Identified[];
  activities: Identified[];
  tasks: Identified[];
  bookingHolds: Identified[];
  roomBlocks: Identified[];
  bookingAttempts: Identified[];
  paymentTransactions: Identified[];
  settings: Record<string, unknown>;
}

export function upsertById<T extends Identified>(list: T[], item: T): T[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) {
    return [...list, item];
  }
  const next = [...list];
  next[index] = { ...next[index], ...item };
  return next;
}
