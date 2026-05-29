// Chicago-local calendar date stored as a UTC-midnight Date for Prisma @db.Date.
// Used as the Digest unique key so re-runs on the same CT day upsert, not dupe.
export function runDateForChicago(): Date {
  const now = new Date();
  const chicago = new Date(now.toLocaleString("en-US", { timeZone: "America/Chicago" }));
  return new Date(Date.UTC(chicago.getFullYear(), chicago.getMonth(), chicago.getDate()));
}
