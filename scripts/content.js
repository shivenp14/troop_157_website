import { isDate } from "./dates.js";

export const limits = { title: 100, body: 3000, location: 160, email: 254, visiting: 1500 };
export const itemIdPattern = /^[A-Za-z0-9_-]{1,80}$/;
export const emptyVisit = { email: "", visiting: "" };
const emailPattern = /^[A-Za-z0-9._+%-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,63}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function checkLength(errors, name, value, missing) {
  if (!value && missing) errors[name] = missing;
  if (value.length > limits[name]) errors[name] = `Use ${limits[name]} characters or fewer.`;
}

export function validateItem(collection, values) {
  const data = { title: values.title.trim(), body: values.body.trim() };
  const errors = {};
  checkLength(errors, "title", data.title, "Enter a title.");
  checkLength(errors, "body", data.body, collection === "events" ? "Enter an event description." : "Enter the announcement.");
  if (collection === "announcements") return { data, errors };

  const { startDate, endDate, startTime, endTime } = values;
  Object.assign(data, { startDate, endDate: endDate || startDate, startTime, endTime, location: values.location.trim() });
  if (!isDate(startDate)) errors.startDate = "Choose a valid start date.";
  if (endDate && !isDate(endDate)) errors.endDate = "Choose a valid end date.";
  else if (endDate && endDate < startDate) errors.endDate = "The end date must be on or after the start date.";
  if (startTime && !timePattern.test(startTime)) errors.startTime = "Choose a valid start time.";
  if (endTime && !timePattern.test(endTime)) errors.endTime = "Choose a valid end time.";
  else if (endTime && !startTime) errors.endTime = "Enter a start time with the end time.";
  else if (endTime && data.endDate === startDate && endTime <= startTime) {
    errors.endTime = "The end time must be after the start time.";
  }
  checkLength(errors, "location", data.location);
  return { data, errors };
}

export function validateVisit(values) {
  const data = { email: values.email.trim(), visiting: values.visiting.trim() };
  const errors = {};
  checkLength(errors, "email", data.email);
  checkLength(errors, "visiting", data.visiting);
  if (data.email && !emailPattern.test(data.email)) errors.email = "Enter a valid public troop email address.";
  return { data, errors };
}

export function mailto(email) {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}`;
}

export function selectHomeAnnouncements(recent, pinned) {
  const featured = pinned || recent[0];
  return { featured, latest: recent.find((entry) => entry.id !== featured?.id) };
}
