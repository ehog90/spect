export function instantToDate(instant: Temporal.Instant): Date {
  return new Date(instant.epochMilliseconds);
}
