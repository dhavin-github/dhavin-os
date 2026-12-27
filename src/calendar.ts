export const zone = "Asia/Kolkata";
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const local = (date = new Date()) => clock.format(date).split(" ");
export const dayOffset = (day: string, amount: number) => {
  const date = new Date(day + "T12:00Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};
export function formatDate(
  day: string,
  opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  },
) {
  return new Date(day + "T12:00Z").toLocaleDateString("en-GB", {
    ...opts,
    timeZone: "UTC",
  });
}
