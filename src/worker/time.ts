/** UTCの YYYY-MM-DDTHH:MM:SSZ */
export function toDateTime(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}
