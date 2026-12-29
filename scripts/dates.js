const timezone = "America/New_York";
const easternDate = new Intl.DateTimeFormat("en-US", {
  timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
});

export function troopToday(now = new Date()) {
  const parts = Object.fromEntries(easternDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateObject(value) {
  return new Date(`${value}T00:00:00Z`);
}

export function isDate(value) {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(dateObject(value).getTime()) &&
    dateObject(value).toISOString().startsWith(value);
}

export function formatDate(value, options = { dateStyle: "medium" }) {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(dateObject(value));
}

export function publicationDate(timestamp) {
  return timestamp ? troopToday(timestamp.toDate()) : "";
}

export function monthOffset(month, offset) {
  const date = dateObject(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  const year = date.getUTCFullYear();
  return year >= 1000 && year <= 9999 ? date.toISOString().slice(0, 7) : month;
}

export function monthDays(month) {
  const first = dateObject(`${month}-01`);
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const days = [];
  first.setUTCDate(1 - first.getUTCDay());
  last.setUTCDate(last.getUTCDate() + 6 - last.getUTCDay());
  while (first <= last) {
    days.push(first.toISOString().split("T")[0]);
    first.setUTCDate(first.getUTCDate() + 1);
  }
  return days;
}

export function monthBounds(month) {
  const last = dateObject(`${month}-01`);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return { from: `${month}-01`, through: last.toISOString().slice(0, 10) };
}

function timeLabel(time) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" })
    .format(new Date(`2000-01-01T${time}:00Z`));
}

export function eventWhen(event) {
  const options = { weekday: "long", month: "long", day: "numeric", year: "numeric" };
  const start = formatDate(event.startDate, options);
  const startTime = event.startTime ? timeLabel(event.startTime) : "";
  const endTime = event.endTime ? timeLabel(event.endTime) : "";
  if (event.startDate !== event.endDate) {
    const end = formatDate(event.endDate, options);
    return `${start}${startTime ? ` at ${startTime} ET` : ""} – ${end}${endTime ? ` at ${endTime} ET` : ""}`;
  }
  return startTime ? `${start} · ${startTime}${endTime ? `–${endTime}` : ""} ET` : start;
}

export function compareEvents(first, second) {
  return first.startDate.localeCompare(second.startDate) ||
    first.startTime.localeCompare(second.startTime) ||
    first.title.localeCompare(second.title) || first.id.localeCompare(second.id);
}
