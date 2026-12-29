import "@fontsource-variable/public-sans";
import "@fontsource/tinos/latin-700.css";
import { adminHref, contentTypes, renderItemEditor, renderVisitEditor, statusBadge } from "./admin-editor.js";
import { createAdminData } from "./admin-data.js";
import { itemIdPattern } from "./content.js";
import { formatDate, publicationDate } from "./dates.js";
import { configured, secureAdminOrigin } from "./firebase-config.js";
import { button, element, focusHeading, heading, link, notice, setTitle } from "./ui.js";

const main = document.querySelector("main");
const nav = document.querySelector(".admin-header nav");
const brand = document.querySelector("[data-admin-brand]");
const signOutButton = document.querySelector("[data-sign-out]");
let data;
let account;
let approved = false;
let generation = 0;
let authGeneration = 0;
let signingIn = false;
let signingOut = false;

function showSessionControls(visible) {
  nav.hidden = !visible;
  brand.hidden = !visible;
  signOutButton.hidden = !visible;
}

function signInScreen({ title, message, primary, error = "", focus = false }) {
  ++generation;
  showSessionControls(false);
  setTitle(title);
  main.classList.add("sign-in-layout");
  main.replaceChildren(element("section", { className: "panel signin-card" },
    heading(title), element("p", { text: message, role: primary ? null : "status" }),
    error ? notice(error, "error") : null,
    element("div", { className: "signin-actions" },
      primary, link("Back to the public site", "index.html", "text-button"))));
  if (focus) focusHeading(main);
}

function googleAction(label = "Continue with Google") {
  return button(label, "button button-primary", async () => {
    if (signingIn) return;
    signingIn = true;
    signInScreen({
      title: "Signing in", message: "Finish signing in with Google to return to website admin.",
    });
    try {
      await data.signIn();
    } catch (error) {
      const messages = {
        "auth/popup-closed-by-user": "The Google window was closed. Try again when you’re ready.",
        "auth/popup-blocked": "Allow pop-ups for this site and try again.",
        "auth/network-request-failed": "Check your connection and try again.",
        "auth/unauthorized-domain": "Sign-in is unavailable on this address. Ask troop leadership for the public site address.",
        "auth/operation-not-allowed": "Google sign-in is unavailable. Check with troop leadership.",
      };
      if (approved) renderRoute({ focus: true });
      else showSignIn("Admin sign-in", messages[error.code] || "Google sign-in could not be completed. Try again.", true);
    } finally {
      signingIn = false;
    }
  });
}

function showSignIn(title = "Admin sign-in", error = "", focus = false) {
  signInScreen({
    title,
    message: "Use the Google account approved by Troop 157 to manage public website content.",
    primary: googleAction(), error, focus,
  });
}

async function checkAccount(user) {
  const request = ++authGeneration;
  const previous = account;
  const wasApproved = approved;
  account = user;
  if (!user) {
    approved = false;
    if (signingOut) showSignIn("Signed out", "", true);
    else if (previous && wasApproved) showSignIn("Session expired", "", true);
    else if (!signingIn) showSignIn();
    return;
  }
  const sameAccount = previous?.uid === user.uid && wasApproved;
  if (!sameAccount) {
    approved = false;
    signInScreen({ title: "Checking admin access", message: "Checking whether your Google account is approved." });
  }
  try {
    const allowed = await data.isApproved(user);
    if (request !== authGeneration) return;
    approved = allowed;
    if (!allowed) {
      signInScreen({
        title: "Admin access unavailable",
        message: "This Google account hasn’t been approved for the Troop 157 website. Use a different account or check with troop leadership.",
        primary: googleAction("Use another Google account"), focus: true,
      });
    } else if (!sameAccount) {
      renderRoute({ focus: !!previous || signingIn });
    }
  } catch {
    if (request !== authGeneration) return;
    approved = false;
    signInScreen({
      title: "Couldn’t check admin access",
      message: "Check your connection and try again.",
      primary: button("Try again", "button button-primary", () => checkAccount(user)), focus: true,
    });
  }
}

function displayHeader(title, description, action) {
  setTitle(title);
  return element("div", { className: "page-heading admin-page-heading" },
    element("div", {}, heading(title), description ? element("p", { text: description }) : null), action);
}

function readRoute() {
  const params = new URLSearchParams(location.search);
  const section = params.get("section");
  return { section: Object.hasOwn(contentTypes, section) || section === "contact" ? section : "", id: params.get("id") };
}

function markNavigation(section) {
  for (const anchor of nav.querySelectorAll("a")) {
    const target = new URL(anchor.href).searchParams.get("section") ?? "";
    if (target === section) anchor.setAttribute("aria-current", "page");
    else anchor.removeAttribute("aria-current");
  }
}

function go(href, flash) {
  const next = new URL(href, location.href);
  if (next.href !== location.href) history.pushState(null, "", next);
  renderRoute({ focus: true, flash });
}

function overview() {
  const options = [
    ["Events", "Calendar entries and activities.", "View events", adminHref("events"), "New event", adminHref("events", "new")],
    ["Announcements", "Troop notices and the featured homepage update.", "View notices", adminHref("announcements"), "New announcement", adminHref("announcements", "new")],
    ["Visit & contact", "Public information for prospective families.", "Edit visit information", adminHref("contact")],
  ];
  return element("div", { className: "overview-grid" }, ...options.map(([title, description, label, href, create, createHref]) =>
    element("section", { className: "panel overview-card" },
      heading(title, "h2"), element("p", { text: description }),
      element("div", { className: "overview-actions" },
        link(label, href, "button"), create ? link(create, createHref, "text-button") : null))));
}

function itemsTable(name, entries, featureId) {
  const columns = ["Title", name === "events" ? "Event date" : "Updated", "Status"];
  return element("div", { className: "panel table-panel" },
    element("table", { className: "admin-table", "aria-label": contentTypes[name].title },
      element("thead", {}, element("tr", {},
        ...columns.map((text) => element("th", { scope: "col", text })))),
      element("tbody", {}, ...entries.map((item) => {
        const date = name === "events" ? item.startDate : publicationDate(item.updatedAt);
        return element("tr", {},
          element("th", { scope: "row" }, link(`${item.title} →`, adminHref(name, item.id)),
            item.id === featureId ? element("p", { className: "field-help", text: "Featured on Home" }) : null),
          element("td", {}, element("time", { datetime: date, text: formatDate(date) })),
          element("td", {}, statusBadge(item.status)));
      }))));
}

async function renderRoute({ focus = false, flash } = {}) {
  if (!approved) return;
  const current = ++generation;
  const { section, id } = readRoute();
  showSessionControls(true);
  markNavigation(section);
  main.classList.remove("sign-in-layout");
  const contentType = contentTypes[section];
  const editor = section === "contact" || contentType && id !== null;
  const title = editor && contentType ? `${id === "new" ? "New" : "Edit"} ${contentType.singular}` :
    contentType?.title ?? (section === "contact" ? "Visit & contact" : "Manage the website");

  if (!section) {
    const updates = element("div", { className: "overview-state", "aria-live": "polite" });
    main.replaceChildren(displayHeader(title, "Update the information families see on the Troop 157 site."), overview(), updates);
    if (focus) focusHeading(main);
    try {
      if (!(await data.hasContent()) && current === generation) {
        updates.replaceChildren(notice("There are no events or announcements yet. Add either to start updating the public site."));
      }
    } catch (error) {
      if (current === generation) routeError(updates, error, flash);
    }
    return;
  }

  const action = !editor ? link(`New ${contentType.singular}`, adminHref(section, "new"), "button button-primary") : null;
  const content = element("div", {}, element("p", { className: "loading", role: "status", text: "Loading…" }));
  const elements = [displayHeader(title, editor ? "" : contentType.description, action)];
  if (flash) elements.push(notice(flash.text, "info", flash.id ?
    link("View on public site →", `${contentType.publicPage}?id=${encodeURIComponent(flash.id)}`) : null));
  main.replaceChildren(...elements, content);
  if (focus && !editor) focusHeading(main);

  try {
    if (section === "contact") {
      const visit = await data.visit();
      if (current !== generation) return;
      main.replaceChildren(content);
      content.className = "editor";
      renderVisitEditor(content, data, visit, focus);
    } else if (editor) {
      if (id !== "new" && !itemIdPattern.test(id)) {
        content.replaceChildren(notice("This item is unavailable.", "error", link("Back to list", adminHref(section))));
        if (focus) focusHeading(main);
        return;
      }
      const result = id === "new" ? { item: null, pinned: false } : await data.item(section, id);
      if (current !== generation) return;
      if (id !== "new" && !result.item) {
        content.replaceChildren(notice("This item is unavailable.", "error", link("Back to list", adminHref(section))));
        if (focus) focusHeading(main);
        return;
      }
      main.replaceChildren(content);
      content.className = "editor";
      renderItemEditor(content, {
        data, name: section, initial: result.item, id: id === "new" ? data.newId(section) : id, pinned: result.pinned,
        finish: (name, message) => go(adminHref(name), message), focus,
      });
    } else {
      const { entries, pinned } = await data.items(section);
      if (current !== generation) return;
      content.replaceChildren(entries.length ? itemsTable(section, entries, pinned) :
        element("div", { className: "panel admin-panel empty-admin" },
          heading(`No ${section} yet`, "h2"),
          element("p", { text: `Create a ${contentType.singular} to start updating the public site.` })));
    }
  } catch (error) {
    if (current === generation) {
      routeError(content, error, flash);
      if (focus && editor) focusHeading(main);
    }
  }
}

function routeError(target, error, flash) {
  const message = error.code === "permission-denied" ?
    "Your account doesn’t have permission to load this information." : "The information couldn’t be loaded. Check your connection.";
  target.replaceChildren(notice(message, "error", button("Try again", "text-button", async () => {
    if (error.code === "permission-denied" && account) await checkAccount(account);
    if (target.isConnected && approved) renderRoute({ focus: true, flash });
  })));
}

signOutButton.addEventListener("click", async () => {
  if (signingOut) return;
  signingOut = true;
  signOutButton.disabled = true;
  try {
    await data.signOut();
    approved = false;
    if (location.search) history.replaceState(null, "", adminHref());
    showSignIn("Signed out", "", true);
  } catch {
    main.prepend(notice("Couldn’t sign out. Try again.", "error"));
  } finally {
    signingOut = false;
    signOutButton.disabled = false;
  }
});

document.addEventListener("click", (event) => {
  const anchor = event.target.closest("a[href]");
  if (!approved || !anchor || event.defaultPrevented || event.button !== 0 ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const next = new URL(anchor.href);
  if (next.origin !== location.origin || next.pathname !== location.pathname || next.hash) return;
  event.preventDefault();
  go(anchor.href);
});
addEventListener("popstate", () => renderRoute({ focus: true }));

if (!secureAdminOrigin) {
  const https = new URL(location.href);
  https.protocol = "https:";
  signInScreen({
    title: "Admin sign-in requires HTTPS",
    message: "Open the secure site to sign in with Google.",
    primary: link("Open secure site", https.href, "button button-primary"),
  });
} else if (!configured) {
  signInScreen({
    title: "Admin sign-in",
    message: "Website administration is unavailable until Troop 157 configures sign-in.",
  });
} else {
  try {
    data = createAdminData();
    data.watchAuth(checkAccount);
  } catch {
    signInScreen({
      title: "Admin sign-in unavailable",
      message: "The website couldn’t start Google sign-in. Check with troop leadership.",
    });
  }
}
