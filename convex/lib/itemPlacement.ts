/**
 * Where an item goes in its store, shared by the backend and by the app,
 * which places items itself while it has no network (OFF-001).
 */

/**
 * The index at which a newly added item goes among the items to do of its
 * store, from the ranks the group remembers (ORD-001). `ranks` holds theirs,
 * in list order; an item never moved by hand goes last.
 */
export function rememberedIndex(
  ownRank: number | undefined,
  ranks: ReadonlyArray<number | undefined>,
): number {
  if (ownRank === undefined) {
    return ranks.length;
  }
  let lastBefore = -1;
  for (const [i, rank] of ranks.entries()) {
    if (rank === undefined) {
      continue;
    }
    if (rank > ownRank) {
      return i;
    }
    lastBefore = i;
  }
  return lastBefore >= 0 ? lastBefore + 1 : ranks.length;
}

/**
 * The `order` of an item placed between two neighbors, or undefined when it
 * takes renumbering them: one has no place, or no number fits in between.
 */
export function orderBetween(
  previous: { order?: number } | undefined,
  next: { order?: number } | undefined,
): number | undefined {
  const low = previous ? previous.order : -1;
  const high = next ? next.order : (low ?? 0) + 2;
  if (low === undefined || high === undefined) {
    return undefined;
  }
  const mid = (low + high) / 2;
  return mid > low && mid < high ? mid : undefined;
}
