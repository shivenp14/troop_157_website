import { eventWhen, formatDate, isDate, monthBounds, monthDays, monthOffset, troopToday } from "./dates.js";
import { publicEvents } from "./public-data.js";
import { button, element, excerpt, link, notice } from "./ui.js";

const views = ["month", "agenda", "past"];
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function setupCalendar() {
  const controls = document.querySelector("[data-calendar-controls]");
  const navigation = document.querySelector(".date-controls");
  const label = document.querySelector("#calendar-label");
  const body = document.querySelector("[data-calendar-body]");
  const status = document.querySelector("[data-calendar-status]");
  const panel = body.parentElement;
  const phone = matchMedia("(max-width: 680px)");
  let generation = 0;
  let view;
  let month;

  function readLocation() {
    const params = new URLSearchParams(location.search);
    view = views.includes(params.get("view")) ? params.get("view") : phone.matches ? "agenda" : "month";
    const requested = params.get("month");
    month = requested && isDate(`${requested}-01`) ? requested : troopToday().slice(0, 7);
  }

  function eventHref(id) {
    const params = new URLSearchParams({ view, month, id });
    return `events.html?${params}`;
  }

  function table(items, today) {
    const days = monthDays(month);
    const row = element("tr", {}, ...weekdays.map((day) =>
      element("th", { scope: "col" }, element("abbr", { title: day, text: day.slice(0, 3) }))));
    const rows = [];
    for (let index = 0; index < days.length; index += 7) {
      rows.push(element("tr", {}, ...days.slice(index, index + 7).map((day) => {
        const inMonth = day.startsWith(month);
        const marker = element("time", {
          text: String(Number(day.slice(-2))),
          datetime: day,
          "aria-label": formatDate(day, { dateStyle: "full" }),
          "aria-current": day === today ? "date" : null,
          className: "day-number",
        });
        const events = inMonth ? items.filter((item) => item.startDate <= day && item.endDate >= day) : [];
        const entries = events.length ? element("ul", { className: "day-events" }, ...events.map((item) =>
          element("li", {}, element("a", {
            href: eventHref(item.id), text: item.title, title: item.title,
          })))) : null;
        return element("td", { className: inMonth ? "" : "outside-month" }, marker, entries);
      })));
    }
    return element("table", { className: "month-table", "aria-labelledby": label.id },
      element("thead", {}, row), element("tbody", {}, ...rows));
  }

  function agenda(items) {
    return element("ul", { className: "agenda-list" }, ...items.map((item) => element("li", {},
      element("p", { className: "entry-date", text: eventWhen(item) }),
      element("h3", {}, link(item.title, eventHref(item.id))),
      element("p", { text: excerpt(item.body) }))));
  }

  async function render() {
    const current = ++generation;
    const today = troopToday();
    const isMonth = view === "month";
    const past = view === "past";
    const monthName = formatDate(`${month}-01`, { month: "long" });
    label.textContent = isMonth ? formatDate(`${month}-01`, { month: "long", year: "numeric" }) :
      past ? "Past events" : "Upcoming events";
    navigation.hidden = !isMonth;
    for (const control of controls.querySelectorAll("button")) {
      control.setAttribute("aria-pressed", String(control.dataset.view === view));
    }
    navigation.querySelector('[data-month-step="-1"]').disabled = monthOffset(month, -1) === month;
    navigation.querySelector('[data-month-step="1"]').disabled = monthOffset(month, 1) === month;
    panel.setAttribute("aria-busy", "true");
    status.textContent = "";
    body.replaceChildren(...(isMonth ? [table([], today)] : []),
      element("p", { className: "calendar-message", text: "Loading events…" }));
    try {
      const items = await publicEvents(isMonth ? monthBounds(month) : past ? { before: today } : { from: today });
      if (current !== generation) return;
      const empty = isMonth ? `No events are posted for ${monthName}.` :
        past ? "No past events are posted right now." : "No upcoming events are posted right now.";
      const display = isMonth ? table(items, today) : items.length ? agenda(items) : null;
      body.replaceChildren(...[display, items.length ? null : element("p", { className: "calendar-message", text: empty })].filter(Boolean));
      status.textContent = `${label.textContent}. ${items.length ? `${items.length} ${items.length === 1 ? "event" : "events"}.` : empty}`;
    } catch {
      if (current !== generation) return;
      body.replaceChildren(...(isMonth ? [table([], today)] : []),
        notice("Couldn’t load calendar events.", "error", button("Try again", "text-button", render)));
    } finally {
      if (current === generation) panel.removeAttribute("aria-busy");
    }
  }

  function navigate() {
    const params = new URLSearchParams({ view });
    if (view === "month") params.set("month", month);
    const url = `?${params}`;
    if (location.search !== url) history.pushState(null, "", url);
    render();
  }

  readLocation();
  controls.hidden = false;
  controls.addEventListener("click", ({ target }) => {
    if (!target.dataset.view || view === target.dataset.view) return;
    view = target.dataset.view;
    navigate();
  });
  navigation.addEventListener("click", ({ target }) => {
    if (target.dataset.monthStep) month = monthOffset(month, Number(target.dataset.monthStep));
    else if (target.hasAttribute("data-today")) month = troopToday().slice(0, 7);
    else return;
    navigate();
  });
  addEventListener("popstate", () => {
    readLocation();
    render();
  });
  render();
}
