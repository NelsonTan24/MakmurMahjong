/**
 * Per-table async mutex to strictly serialize concurrent booking mutations
 * on the same table and guarantee zero double-booking races.
 */
const tableQueues = new Map<string, Promise<unknown>>();

export async function withTableLock<T>(tableId: string, task: () => Promise<T>): Promise<T> {
  const previous = tableQueues.get(tableId) ?? Promise.resolve();

  let releaseCurrent: () => void = () => {};
  const currentGate = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });

  const chained = previous.then(() => currentGate);
  tableQueues.set(tableId, chained);

  await previous;
  try {
    return await task();
  } finally {
    releaseCurrent();
    if (tableQueues.get(tableId) === chained) {
      tableQueues.delete(tableId);
    }
  }
}
