export function newestUpdatesFirst<T extends { date: string }>(history: readonly T[]) {
  return [...history].sort((a, b) => b.date.localeCompare(a.date));
}
