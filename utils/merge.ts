import { AppState } from "../types";

function mergeByUpdatedAt<T extends { id: string; updatedAt: string }>(local: T[], remote: T[]): T[] {
  const merged = new Map(remote.map((item) => [item.id, item]));
  for (const item of local) {
    const other = merged.get(item.id);
    if (!other || new Date(item.updatedAt).getTime() > new Date(other.updatedAt).getTime()) {
      merged.set(item.id, item);
    }
  }
  return Array.from(merged.values());
}

/**
 * Folds a sync response into the current state. The response was built from the
 * state as it was when the request started, so anything the user entered since
 * then exists only in `local` and must survive.
 */
export function mergeSyncedState(local: AppState, remote: AppState): AppState {
  const remoteTxIds = new Set(remote.transactions.map((t) => t.id));
  return {
    deviceId: local.deviceId,
    kids: mergeByUpdatedAt(local.kids, remote.kids),
    categories: mergeByUpdatedAt(local.categories, remote.categories),
    transactions: [
      ...remote.transactions,
      ...local.transactions.filter((t) => !remoteTxIds.has(t.id)),
    ],
  };
}
