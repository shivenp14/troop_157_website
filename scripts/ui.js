export function element(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  const { className, text, ...attributes } = options;
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) {
    if (value != null) node.setAttribute(name, value);
  }
  node.append(...children.filter((child) => child != null));
  return node;
}

export function link(text, href, className) {
  return element("a", { text, href, className });
}

export function button(text, className = "button", listener) {
  const control = element("button", { type: "button", text, className });
  if (listener) control.addEventListener("click", listener);
  return control;
}

export function notice(text, kind = "info", action) {
  return element("div", {
    className: `notice notice-${kind}`,
    role: kind === "error" ? "alert" : "status",
  }, element("span", { text }), action);
}

export function heading(text, level = "h1") {
  return element(level, { text });
}

export function setTitle(title) {
  document.title = `${title} | Troop 157`;
}

export function focusHeading(container) {
  const title = container.querySelector("h1, h2");
  if (title) {
    title.tabIndex = -1;
    title.focus();
  }
}

export function excerpt(text, length = 200) {
  const plain = text.replace(/\s+/g, " ");
  if (plain.length <= length) return plain;
  return `${plain.slice(0, length).replace(/\s+\S*$/, "") || plain.slice(0, length)}…`;
}
