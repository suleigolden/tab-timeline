// Pure helpers for writing only what changed (and for keeping the record count bounded).

// `before` maps id -> JSON string of the record as stored. Returns the records to write and the
// ids to delete so `after` (id -> record) ends up in the database.
export function diffRecords(before, after) {
  const puts = [];
  for (const [id, rec] of Object.entries(after)) {
    if (before[id] !== JSON.stringify(rec)) puts.push(rec);
  }
  const deletes = Object.keys(before).filter((id) => !(id in after));
  return { puts, deletes };
}

// Drops the oldest records (by close time, else last activity) until at most `max` remain.
export function evictOldest(tabs, max) {
  const ids = Object.keys(tabs);
  if (ids.length <= max) return;
  const age = (id) => tabs[id].closedAt || tabs[id].lastActive || 0;
  ids
    .sort((a, b) => age(a) - age(b))
    .slice(0, ids.length - max)
    .forEach((id) => delete tabs[id]);
}
