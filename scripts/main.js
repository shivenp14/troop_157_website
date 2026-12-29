import "@fontsource-variable/public-sans";
import "@fontsource/tinos/latin-700.css";
import { mailto, selectHomeAnnouncements } from "./content.js";
import { eventWhen, formatDate, publicationDate, troopToday } from "./dates.js";
import { configured } from "./firebase-config.js";
import { publicAnnouncements, publicFeatured, publicVisit, readPublicItem, upcomingPreview } from "./public-data.js";
import { setupCalendar } from "./calendar.js";
import { button, element, excerpt, heading, link, notice, setTitle } from "./ui.js";

const find = (selector) => document.querySelector(selector);
const itemLink = (page, id) => `${page}.html?id=${encodeURIComponent(id)}`;
const params = new URLSearchParams(location.search);

function dateLine(item, pinned = false, short = false) {
  const date = publicationDate(item.publishedAt);
  const display = date && formatDate(date, short ? { month: "short", day: "numeric" } : undefined);
  const time = date ? element("time", { datetime: date, text: display }) : null;
  return element("p", { className: "entry-date" }, pinned ? element("strong", { text: "Pinned" }) : null, time);
}

async function load(target, resource, fetchData, render, loading = true) {
  if (loading) target.replaceChildren(element("p", { className: "loading", role: "status", text: `Loading ${resource}…` }));
  try {
    render(await fetchData());
  } catch {
    target.replaceChildren(notice(`Couldn’t load ${resource}.`, "error",
      button("Try again", "text-button", () => load(target, resource, fetchData, render, loading))));
  }
}

function home() {
  const updates = find("[data-home-announcements]");
  const events = find("[data-home-events]");
  load(updates, "announcements", () => Promise.all([
    publicAnnouncements(2),
    publicFeatured().catch(() => null),
  ]), ([recent, pinned]) => {
    const { featured, latest } = selectHomeAnnouncements(recent, pinned);
    if (!featured) {
      updates.replaceChildren(element("p", { className: "feature-card", text: "No announcements right now." }));
      return;
    }
    const card = element("article", { className: "feature-card" },
      dateLine(featured, featured.id === pinned?.id, true),
      element("h3", {}, link(featured.title, itemLink("announcements", featured.id))),
      element("p", { text: excerpt(featured.body) }));
    updates.replaceChildren(card);
    if (latest) {
      const date = publicationDate(latest.publishedAt);
      updates.append(element("div", { className: "recent-line" },
        link(latest.title, itemLink("announcements", latest.id)),
        element("time", { datetime: date, text: formatDate(date, { month: "short", day: "numeric" }) })));
    }
  });

  load(events, "events", () => upcomingPreview(troopToday()), (items) => {
    if (!items.length) {
      events.replaceChildren(element("p", { text: "No upcoming events are posted right now." }));
      return;
    }
    const list = element("ul", { className: "home-event-list" });
    for (const event of items) {
      list.append(element("li", {},
        element("time", { className: "date-stamp", datetime: event.startDate },
          element("span", { text: formatDate(event.startDate, { month: "short" }) }),
          element("strong", { text: formatDate(event.startDate, { day: "numeric" }) })),
        element("div", {},
          link(event.title, itemLink("events", event.id)),
          element("p", { text: `${formatDate(event.startDate, { weekday: "long" })}${event.body ? ` · ${excerpt(event.body, 58)}` : ""}` })),
        element("span", { "aria-hidden": "true", className: "row-arrow", text: "→" })));
    }
    events.replaceChildren(list);
  });
}

function announcements() {
  const panel = find("[data-announcements]");
  load(panel, "announcements", () => Promise.all([
    publicAnnouncements(),
    publicFeatured().catch(() => null),
  ]), ([items, pinned]) => {
    if (!items.length) {
      panel.replaceChildren(element("p", { text: "No announcements right now." }));
      return;
    }
    const ordered = pinned ? [pinned, ...items.filter((item) => item.id !== pinned.id)] : items;
    panel.replaceChildren(...ordered.map((item) => element("article", { className: "announcement-row" },
      dateLine(item, item.id === pinned?.id),
      heading(item.title, "h2"),
      element("p", { text: excerpt(item.body) }),
      element("a", {
        className: "announcement-link", href: itemLink("announcements", item.id),
        text: "Read announcement →", "aria-label": `Read announcement ${item.title}`,
      }))));
  });
}

function visit() {
  const status = find("[data-visit-status]");
  load(status, "visit information", publicVisit, ({ visiting, email }) => {
    if (visiting) find("[data-visit-instructions]").textContent = visiting;
    if (email) find("[data-visit-email]").replaceChildren(link(email, mailto(email)));
    status.replaceChildren();
  });
}

function detail(name, id) {
  const main = find("[data-page-content]");
  const isEvent = name === "events";
  const label = isEvent ? "Event" : "Announcement";
  const backParams = new URLSearchParams(params);
  backParams.delete("id");
  const backHref = `${name}.html${isEvent && backParams.size ? `?${backParams}` : ""}`;
  const back = link(isEvent ? "← Back to calendar" : "← All announcements", backHref, "back-link");
  const content = element("div", { "aria-live": "polite" });
  main.replaceChildren(back, content);
  load(content, label.toLowerCase(), () => readPublicItem(name, id), (item) => {
    if (!item) {
      setTitle(`${label} unavailable`);
      content.replaceChildren(heading(`${label} unavailable`),
        element("p", { text: `This ${label.toLowerCase()} is no longer available.` }));
      return;
    }
    setTitle(item.title);
    const panel = element("article", { className: "panel roomy detail-panel" });
    if (isEvent) {
      panel.append(element("p", { className: "event-when", text: eventWhen(item) }),
        heading("Event details", "h2"));
      if (item.location) panel.append(element("p", { className: "event-location", text: item.location }));
    } else {
      panel.append(dateLine(item));
    }
    panel.append(element("p", { className: "preserve-lines", text: item.body }));
    content.replaceChildren(heading(item.title), panel);
  });
}

const page = document.body.dataset.page;
if (params.has("id") && (page === "calendar" || page === "announcements")) {
  detail(page === "calendar" ? "events" : page, params.get("id"));
} else if (page === "calendar") {
  setupCalendar();
  if (configured) {
    const sidebar = find("[data-sidebar-announcement]");
    load(sidebar, "announcements", () => publicAnnouncements(1), ([latest]) => {
      sidebar.replaceChildren(latest ? link(latest.title, itemLink("announcements", latest.id)) : "No announcements right now.");
    }, false);
  }
} else if (configured) {
  ({ home, announcements, contact: visit })[page]();
}
