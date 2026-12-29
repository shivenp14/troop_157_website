import { emptyVisit, limits, mailto, validateItem, validateVisit } from "./content.js";
import { eventWhen } from "./dates.js";
import { button, element, focusHeading, heading, link, notice, setTitle } from "./ui.js";

export const contentTypes = {
  events: { title: "Events", singular: "event", description: "Manage public calendar entries.", publicPage: "events.html" },
  announcements: {
    title: "Announcements", singular: "announcement", description: "Manage troop notices and the featured homepage update.",
    publicPage: "announcements.html",
  },
};

const emptyItem = { title: "", body: "", startDate: "", endDate: "", startTime: "", endTime: "", location: "" };
const inputBounds = { min: "1000-01-01", max: "9999-12-31" };

export function adminHref(section, id) {
  if (!section) return "admin.html";
  const params = new URLSearchParams({ section });
  if (id) params.set("id", id);
  return `admin.html?${params}`;
}

export function statusBadge(status) {
  return element("span", {
    className: `badge badge-${status}`, text: status === "published" ? "Published" : "Draft",
  });
}

export function mutationError(error) {
  if (error.code === "editor-conflict") return error.message;
  if (error.code === "permission-denied") return "Your account no longer has permission to make this change. Check with troop leadership.";
  if (error.code === "unauthenticated") return "Your session expired. Sign in again to continue.";
  return "The change could not be saved. Check your connection and try again.";
}

function field(name, label, value, options = {}) {
  const { type = "text", help, required, placeholder, ...extra } = options;
  const error = element("p", { className: "field-error", id: `field-${name}-error`, hidden: "" });
  const helpText = help ? element("p", { className: "field-help", id: `field-${name}-help`, text: help }) : null;
  const attributes = {
    id: `field-${name}`, name, placeholder, required: required ? "" : null, maxlength: limits[name],
    "aria-describedby": help ? helpText.id : null, ...extra,
  };
  const input = type === "textarea" ? element("textarea", attributes) : element("input", { ...attributes, type });
  input.value = value;
  return element("div", { className: "field" },
    element("label", { for: input.id, text: label }), input, helpText, error);
}

function setErrors(form, errors) {
  let firstInvalid;
  for (const flag of form.querySelectorAll(".field-error")) {
    const id = flag.id.replace(/-error$/, "");
    const input = form.querySelector(`#${id}`);
    const message = errors[input.name];
    const helpId = `${id}-help`;
    const describedBy = [form.querySelector(`#${helpId}`) ? helpId : "", message ? flag.id : ""].filter(Boolean);
    if (describedBy.length) input.setAttribute("aria-describedby", describedBy.join(" "));
    else input.removeAttribute("aria-describedby");
    flag.hidden = !message;
    flag.textContent = message ?? "";
    if (message) {
      input.setAttribute("aria-invalid", "true");
      firstInvalid ??= input;
    } else {
      input.removeAttribute("aria-invalid");
    }
  }
  firstInvalid?.focus();
}

function showMessage(slot, text, kind, action) {
  slot.replaceChildren(notice(text, kind, action));
}

function sectionTitle(title, description, badge) {
  return element("div", { className: "page-heading editor-heading" },
    element("div", {}, heading(title), description ? element("p", { text: description }) : null), badge);
}

function setScreen(root, title, children, focus) {
  root.replaceChildren(...children);
  setTitle(title);
  if (focus) focusHeading(root);
}

function actions(...children) {
  return element("div", { className: "editor-actions" }, ...children);
}

function review(root, { title, description, preview, back, commitLabel, commit, safety }) {
  const messages = element("div", { className: "editor-messages" });
  const primary = button(commitLabel, "button button-primary", () => save(primary, messages, commit));
  const card = element("section", { className: "panel admin-panel" },
    heading("Public preview", "h2"), preview, safety ? element("p", { className: "field-help", text: safety }) : null,
    actions(button("Edit details", "button", back), primary));
  setScreen(root, title, [
    button("← Back to editing", "text-button editor-back", back),
    sectionTitle(title, description), messages, card,
  ], true);
}

function confirmation(root, { title, description, cancel, confirmLabel, commit }) {
  const messages = element("div", { className: "editor-messages" });
  const confirm = button(confirmLabel, "button button-danger", () => save(confirm, messages, commit));
  const card = element("section", { className: "panel admin-panel confirmation-card" },
    heading(title), element("p", { text: description }), messages,
    actions(button("Cancel", "button", cancel), confirm));
  setScreen(root, title, [button("← Back to editing", "text-button editor-back", cancel), card], true);
}

async function save(control, messages, commit) {
  if (control.disabled) return;
  // Keep review/edit/remove actions from overlapping while a transaction is in flight.
  const screen = control.closest(".editor");
  const controls = [...screen.querySelectorAll("button, input, textarea")].filter((node) => !node.disabled);
  controls.forEach((node) => { node.disabled = true; });
  messages.replaceChildren(notice("Saving…"));
  try {
    await commit();
  } catch (error) {
    showMessage(messages, mutationError(error), "error");
  } finally {
    controls.forEach((node) => { node.disabled = false; });
    if (control.isConnected) control.focus();
  }
}

function editorForm(fields, formActions) {
  return element("form", { className: "panel admin-panel", novalidate: "" }, ...fields, formActions);
}

function valuesOf(form, initial, names) {
  const values = new FormData(form);
  return { ...initial, ...Object.fromEntries(names.map((name) => [name, values.get(name)])) };
}

function publicPreview(name, data, feature) {
  const isEvent = name === "events";
  return element("div", { className: "review-preview" },
    element("p", { className: "entry-date", text: isEvent ? eventWhen(data) : "Troop announcement" }),
    heading(data.title, "h3"),
    isEvent && data.location ? element("p", { className: "event-location", text: data.location }) : null,
    element("p", { className: "preserve-lines", text: data.body }),
    feature ? element("p", { className: "field-help", text: "Featured on Home" }) : null);
}

export function renderItemEditor(root, { data, name, initial, id, pinned, finish, focus }) {
  const { title: listTitle, singular } = contentTypes[name];
  const isEvent = name === "events";
  let item = initial;
  let values = { ...emptyItem, ...initial };
  if (values.endDate === values.startDate) values.endDate = "";
  let feature = item?.status === "published" ? pinned : item?.featureOnPublish === true;

  function render(focusEditor, message) {
    const published = item?.status === "published";
    const title = `${item ? "Edit" : "New"} ${singular}`;
    const description = isEvent ? "Enter the details to share with troop families." : "Write the update families will see.";
    const messages = element("div", { className: "editor-messages" });
    const fields = [field("title", "Title", values.title, { required: true, placeholder: "Enter a title" })];
    if (isEvent) {
      fields.push(
        element("div", { className: "field-pair" },
          field("startDate", "Start date", values.startDate, { type: "date", required: true, ...inputBounds }),
          field("endDate", "End date (optional)", values.endDate, { type: "date", ...inputBounds })),
        element("div", { className: "field-pair" },
          field("startTime", "Start time (optional)", values.startTime, { type: "time" }),
          field("endTime", "End time (optional)", values.endTime, { type: "time" })),
        field("location", "Public location (optional)", values.location, { placeholder: "Add a public location if approved" }));
    }
    fields.push(field("body", isEvent ? "Description" : "Announcement", values.body, {
      type: "textarea", required: true,
      placeholder: isEvent ? "Add a short description for families" : "Enter the update families will see",
      help: "Share only approved public details. Leave out youth personal information and private meeting locations.",
    }));
    const featureInput = element("input", { type: "checkbox", name: "feature", id: "feature", "aria-describedby": "feature-help" });
    featureInput.checked = feature;
    if (!isEvent) fields.push(element("div", { className: "check-field" },
      element("label", { for: "feature" }, featureInput, "Feature on Home"),
      element("p", { className: "field-help", id: "feature-help", text: "When published, this replaces the current featured announcement." })));

    const draft = published ? null : button("Save draft");
    const reviewLabel = published ? "Review changes" : "Review & publish";
    const reviewButton = element("button", { className: "button button-primary", type: "submit", text: reviewLabel });
    const form = editorForm(fields, actions(link("Cancel", adminHref(name), "button"), draft, reviewButton));
    const removal = item ? button(published ? `Unpublish ${singular}` : "Delete draft", "text-button danger-link") : null;
    if (isEvent || removal) form.append(element("div", { className: "editor-end" },
      isEvent ? element("p", { text: "Times are Eastern." }) : null, removal));

    const names = isEvent ? ["title", "body", "startDate", "endDate", "startTime", "endTime", "location"] : ["title", "body"];
    function capture() {
      values = valuesOf(form, values, names);
      feature = featureInput.checked;
      const result = validateItem(name, values);
      for (const fieldName of ["startDate", "endDate", "startTime", "endTime"]) {
        if (form.elements.namedItem(fieldName)?.validity.badInput) result.errors[fieldName] = "Enter a complete date or time.";
      }
      setErrors(form, result.errors);
      if (Object.keys(result.errors).length) {
        showMessage(messages, "Check the marked fields and try again.", "error");
        return null;
      }
      messages.replaceChildren();
      return result.data;
    }

    draft?.addEventListener("click", () => {
      const valid = capture();
      if (!valid) return;
      save(draft, messages, async () => {
        const revision = await data.saveItem(name, id, item?.revision ?? 0, valid, "draft", feature);
        if (!root.isConnected) return;
        item = { ...valid, status: "draft", revision, featureOnPublish: feature };
        history.replaceState(null, "", adminHref(name, id));
        render(true, "Draft saved. It stays private until you publish it.");
      });
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const valid = capture();
      if (!valid) return;
      const pinPreference = published && feature === pinned ? undefined : feature;
      review(root, {
        title: published ? `Review changes to ${singular}` : `Review ${singular}`,
        description: `Check how this ${singular} will appear to families.`,
        preview: publicPreview(name, valid, !isEvent && feature),
        back: () => render(true),
        commitLabel: published ? "Publish changes" : `Publish ${singular}`,
        safety: "Confirm that these details are approved for public use.",
        commit: async () => {
          await data.saveItem(name, id, item?.revision ?? 0, valid, "published", pinPreference);
          if (root.isConnected) finish(name, {
            text: published ? "Changes published. The update is visible on the public site." :
              `${isEvent ? "Event" : "Announcement"} published. The update is visible on the public site.`, id,
          });
        },
      });
    });

    removal?.addEventListener("click", () => {
      // Preserve local edits if the administrator cancels the confirmation.
      values = valuesOf(form, values, names);
      feature = featureInput.checked;
      confirmation(root, {
        title: published ? `Unpublish ${singular}?` : "Delete draft?",
        description: published ? `${item.title} will be removed from the public site and kept as a draft.` :
          `${item.title} will be permanently removed from the admin list.`,
        cancel: () => render(true),
        confirmLabel: published ? `Unpublish ${singular}` : "Delete draft",
        commit: async () => {
          if (published) {
            const revision = await data.saveItem(name, id, item.revision, validateItem(name, item).data, "draft", false);
            if (!root.isConnected) return;
            item = { ...item, status: "draft", revision, featureOnPublish: false };
            feature = false;
            // Show the saved draft that was actually taken off the site.
            values = { ...emptyItem, ...item };
            if (values.endDate === values.startDate) values.endDate = "";
            render(true, `${isEvent ? "Event" : "Announcement"} unpublished. It can be edited and published again.`);
          } else {
            await data.removeDraft(name, id, item.revision);
            if (root.isConnected) finish(name, { text: "Draft deleted." });
          }
        },
      });
    });

    setScreen(root, title, [
      link(`← Back to ${listTitle.toLowerCase()}`, adminHref(name), "back-link"),
      sectionTitle(title, description, item ? statusBadge(item.status) : null), messages, form,
    ], focusEditor);
    if (message) showMessage(messages, message, "info");
  }
  render(focus);
}

function visitPreview(values) {
  return element("div", { className: "review-preview visit-preview" },
    heading("Visiting the troop", "h3"),
    element("p", { className: "preserve-lines", text: values.visiting || "Information about arranging a visit will be posted here." }),
    heading("Contact the troop", "h3"),
    values.email ? element("p", {}, link(values.email, mailto(values.email))) :
      element("p", { text: "A public troop email address will be added here." }));
}

export function renderVisitEditor(root, data, initial, focus) {
  let values = { ...emptyVisit, ...initial };
  let revision = initial.revision;
  function render(focusEditor, message) {
    const messages = element("div", { className: "editor-messages" });
    const form = editorForm([
      field("email", "Public email address (optional)", values.email, {
        type: "email", placeholder: "Add the approved troop email address",
        help: "Leave empty until a troop address is approved for the public site.",
      }),
      field("visiting", "Visiting instructions (optional)", values.visiting, {
        type: "textarea", placeholder: "Add approved information for families",
        help: "Share only approved public meeting details. Leave out personal contact details and private locations.",
      }),
    ], actions(link("Cancel", adminHref(), "button"),
      element("button", { className: "button button-primary", type: "submit", text: "Review public details" })));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      values = valuesOf(form, values, ["email", "visiting"]);
      const { data: valid, errors } = validateVisit(values);
      setErrors(form, errors);
      if (Object.keys(errors).length) {
        showMessage(messages, "Check the marked fields and try again.", "error");
        return;
      }
      review(root, {
        title: "Review visit information",
        description: "Confirm the contact information families will see.",
        preview: visitPreview(valid),
        back: () => render(true),
        commitLabel: "Publish visit information",
        safety: "Confirm that these details are approved for public use.",
        commit: async () => {
          await data.saveVisit(revision, valid);
          if (!root.isConnected) return;
          revision += 1;
          values = valid;
          render(true, "Visit information updated.");
        },
      });
    });
    setScreen(root, "Visit & contact", [
      sectionTitle("Visit & contact", "Edit the public email address and visiting instructions."), messages, form,
      message ? element("section", { className: "panel admin-panel saved-preview" }, heading("Current public preview", "h2"),
        visitPreview(values), link("View Visit & contact →", "contact.html", "section-link")) : null,
    ].filter(Boolean), focusEditor);
    if (message) showMessage(messages, message, "info");
  }
  render(focus);
}
