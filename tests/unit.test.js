import assert from "node:assert/strict";
import test from "node:test";
import { mailto, selectHomeAnnouncements, validateItem, validateVisit } from "../scripts/content.js";
import { compareEvents, eventWhen, isDate, monthBounds, monthDays, monthOffset, troopToday } from "../scripts/dates.js";

test("the troop date follows Eastern midnight across DST and the new year", () => {
  assert.equal(troopToday(new Date("2027-01-01T04:59:00Z")), "2026-12-31");
  assert.equal(troopToday(new Date("2027-01-01T05:00:00Z")), "2027-01-01");
  assert.equal(troopToday(new Date("2027-07-01T03:59:00Z")), "2027-06-30");
  assert.equal(troopToday(new Date("2027-07-01T04:00:00Z")), "2027-07-01");
});

test("calendar weeks, leap days, and month boundaries use actual civil dates", () => {
  assert.equal(isDate("2028-02-29"), true);
  assert.equal(isDate("2100-02-29"), false);
  assert.equal(isDate("2000-02-29"), true);
  assert.equal(isDate("2027-04-31"), false);
  assert.equal(isDate("2027-00-10"), false);
  assert.equal(monthOffset("2026-12", 1), "2027-01");
  assert.equal(monthOffset("2027-01", -1), "2026-12");
  assert.deepEqual(monthBounds("2028-02"), { from: "2028-02-01", through: "2028-02-29" });
  const grid = monthDays("2027-01");
  assert.equal(grid.length, 42);
  assert.equal(grid[0], "2026-12-27");
  assert.equal(grid.at(-1), "2027-02-06");
  assert.equal(monthDays("9999-12").at(-1), "+010000-01-01");
});

test("event validation fills an omitted end date and checks order and time", () => {
  const fields = { title: "  Activity ", body: " Details ", startDate: "2027-01-30",
    endDate: "", startTime: "", endTime: "", location: "" };
  assert.deepEqual(validateItem("events", fields), {
    data: { ...fields, title: "Activity", body: "Details", endDate: "2027-01-30" }, errors: {},
  });
  assert.ok(validateItem("events", { ...fields, endDate: "2027-01-29" }).errors.endDate);
  assert.ok(validateItem("events", { ...fields, endTime: "10:00" }).errors.endTime);
  assert.ok(validateItem("events", { ...fields, startTime: "21:00", endTime: "08:00" }).errors.endTime);
  const overnight = validateItem("events", { ...fields, startTime: "21:00", endTime: "08:00", endDate: "2027-01-31" });
  assert.deepEqual(overnight.errors, {});
  assert.match(eventWhen(overnight.data), /January 30, 2027 at 9:00 PM ET.*January 31, 2027 at 8:00 AM ET/);
  assert.ok(compareEvents({ ...fields, id: "first", startTime: "08:00" }, { ...fields, id: "second", startTime: "09:00" }) < 0);
});

test("homepage never duplicates a featured notice", () => {
  const [newest, older, pinned] = ["a", "b", "c"].map((id) => ({ id }));
  assert.deepEqual(selectHomeAnnouncements([newest, older], newest), { featured: newest, latest: older });
  assert.deepEqual(selectHomeAnnouncements([newest, older], pinned), { featured: pinned, latest: newest });
  assert.deepEqual(selectHomeAnnouncements([newest], null), { featured: newest, latest: undefined });
});

test("contact only allows a plain email address and supports clearing both fields", () => {
  assert.deepEqual(validateVisit({ email: "", visiting: "" }).errors, {});
  assert.ok(validateVisit({ email: "x@example.test?bcc=other@example.test", visiting: "" }).errors.email);
  assert.deepEqual(validateVisit({ email: "events+visits@example.test", visiting: "Approved note" }).errors, {});
  assert.equal(mailto("events+visits@example.test"), "mailto:events%2Bvisits@example.test");
});
