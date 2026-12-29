import { expect, test } from "@playwright/test";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";
import { formatDate, monthOffset, troopToday } from "../scripts/dates.js";

const projectId = "demo-troop157";
const authEmulator = "http://127.0.0.1:9099";
const plainSite = "http://127.0.0.1:4174/";

test("the production build works with no configuration and the public header fits both widths", async ({ page }, testInfo) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(plainSite);
  await expect(page.getByRole("heading", { name: "Welcome to Troop 157" })).toBeVisible();
  await expect(page.getByText(/We’re a Scouts BSA troop that explores the outdoors/)).toBeVisible();
  await expect(page.getByText("No announcements right now.")).toBeVisible();
  await expect(page.getByText("No upcoming events are posted right now.", { exact: true })).toBeVisible();
  const banner = page.locator(".woodland-banner");
  await expect(banner).toHaveCSS("height", "139px");
  const imageUrl = await banner.evaluate((node) => getComputedStyle(node).backgroundImage.match(/url\("([^"]+)/)?.[1]);
  expect((await page.request.get(imageUrl)).ok()).toBe(true);
  const loadedFonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family.replaceAll('"', ""));
  });
  expect(loadedFonts).toEqual(expect.arrayContaining(["Tinos", "Public Sans Variable"]));
  await page.screenshot({ path: testInfo.outputPath("home-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(banner).toHaveCSS("height", "104px");
  await expect(page.getByRole("navigation").getByRole("link", { name: "Visit & contact" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("home-phone.png"), fullPage: true });
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(banner).toHaveCSS("height", "104px");
  await expect(page.getByRole("button", { name: "Agenda", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Upcoming events" })).toBeVisible();
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole("link", { name: "Admin sign-in" }).click();
  await expect(page.getByRole("heading", { name: "Admin sign-in requires HTTPS" })).toBeVisible();
  expect(requests.every((url) => url.startsWith(plainSite))).toBe(true);
});

test("calendar navigation works at the Pages project path and recovers from a public read failure", async ({ page }) => {
  await page.goto("events.html");
  const today = troopToday();
  const month = today.slice(0, 7);
  const formatMonth = (value) => formatDate(`${value}-01`, { month: "long", year: "numeric" });
  await expect(page.getByRole("heading", { name: formatMonth(month) })).toBeVisible();
  await expect(page.locator("[aria-current=date]")).toHaveAttribute("datetime", today);
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: formatMonth(monthOffset(month, 1)) })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: formatMonth(month) })).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByRole("heading", { name: formatMonth(monthOffset(month, -1)) })).toBeVisible();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByRole("heading", { name: formatMonth(month) })).toBeVisible();
  await page.getByRole("button", { name: "Past events", exact: true }).click();
  await expect(page.getByText("No past events are posted right now.", { exact: true })).toBeVisible();

  const offline = "http://127.0.0.1:8080/**";
  await page.route(offline, (route) => route.abort("failed"));
  await page.reload();
  const error = page.getByRole("alert").filter({ hasText: "Couldn’t load calendar events." });
  await expect(error).toBeVisible();
  await page.unroute(offline);
  await error.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No past events are posted right now.", { exact: true })).toBeVisible();
});

async function emulatorPopup(page, action) {
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: action }).click();
  return opened;
}

async function addEmulatorAccount(page, action, email) {
  const popup = await emulatorPopup(page, action);
  await popup.getByRole("button", { name: "Add new account" }).click();
  await popup.locator("#email-input").fill(email);
  await popup.locator("#sign-in").click();
}

async function allowAccount(email, enabled = true) {
  const response = await fetch(`${authEmulator}/identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:batchGet`, {
    headers: { Authorization: "Bearer owner" },
  });
  expect(response.ok).toBe(true);
  const { users } = await response.json();
  const user = users.find((account) => account.email === email);
  expect(user).toBeTruthy();
  const env = await initializeTestEnvironment({ projectId });
  try {
    await env.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), "adminAllowlist", user.localId), { enabled }));
  } finally {
    await env.cleanup();
  }
}

test("Google authorization, event and notice publishing, contact review, and sign-out work end to end", async ({ page, context }, testInfo) => {
  // The emulator’s login widget references optional remote styles. Keep the test local.
  await context.route(/https:\/\/(unpkg\.com|fonts\.(googleapis|gstatic)\.com)\//, (route) => route.abort());
  const visitor = await context.newPage();
  const signIn = "Continue with Google";
  await page.goto("admin.html");
  await expect(page.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("signin-desktop.png"), fullPage: true });
  const canceled = await emulatorPopup(page, signIn);
  await canceled.close();
  await expect(page.getByRole("alert")).toContainText("Google window was closed");

  const deniedTitle = page.getByRole("heading", { name: "Admin access unavailable" });
  await addEmulatorAccount(page, signIn, "unauthorized@example.test");
  await expect(deniedTitle).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin navigation" })).toBeHidden();
  const adult = "approved@example.test";
  await addEmulatorAccount(page, "Use another Google account", adult);
  await expect(deniedTitle).toBeVisible();
  await allowAccount(adult);
  const login = await emulatorPopup(page, "Use another Google account");
  await login.getByText(adult, { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Manage the website" })).toBeVisible();
  await expect(page.getByText(/There are no events or announcements yet/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("overview-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("overview-phone.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("link", { name: "New event", exact: true }).click();
  await page.getByRole("button", { name: "Review & publish" }).click();
  await expect(page.getByRole("alert")).toContainText("Check the marked fields");
  await expect(page.getByLabel("Title")).toBeFocused();
  await page.getByLabel("Title").fill("Test troop outing");
  await page.getByLabel("Start date").fill(troopToday());
  await page.getByLabel("Description", { exact: true }).fill("Approved event details.");
  const offline = "http://127.0.0.1:8080/**";
  await page.route(offline, (route) => route.abort("failed"));
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert")).toContainText("The change could not be saved.", { timeout: 30000 });
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue("Approved event details.");
  await page.unroute(offline);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toContainText("Draft saved");
  const eventId = new URL(page.url()).searchParams.get("id");
  const eventUrl = `events.html?id=${eventId}`;
  await visitor.goto(eventUrl);
  await expect(visitor.getByRole("heading", { name: "Event unavailable" })).toBeVisible();

  await page.getByRole("button", { name: "Review & publish" }).click();
  await expect(page.getByRole("heading", { name: "Public preview" })).toBeVisible();
  await page.getByRole("button", { name: "Edit details" }).click();
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue("Approved event details.");
  await page.getByRole("button", { name: "Review & publish" }).click();
  await page.getByRole("button", { name: "Publish event" }).click();
  await expect(page.getByRole("status")).toContainText("Event published.");
  await visitor.goto("events.html");
  await visitor.getByRole("link", { name: "Test troop outing" }).press("Enter");
  await expect(visitor.getByRole("heading", { name: "Event details" })).toBeVisible();
  await expect(visitor.getByText("Approved event details.")).toBeVisible();
  await visitor.getByRole("link", { name: "Back to calendar" }).click();
  await expect(visitor.getByRole("link", { name: "Test troop outing" })).toBeVisible();

  await page.getByRole("link", { name: /Test troop outing/ }).click();
  const staleEditor = await context.newPage();
  const editorUrl = page.url();
  await staleEditor.goto(editorUrl);
  await expect(staleEditor.getByLabel("Description", { exact: true })).toHaveValue("Approved event details.");
  await page.getByLabel("Description", { exact: true }).fill("Changed event details.");
  await page.getByRole("button", { name: "Review changes" }).click();
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByRole("status")).toContainText("Changes published.");
  await staleEditor.getByLabel("Description", { exact: true }).fill("Stale edit");
  await staleEditor.getByRole("button", { name: "Review changes" }).click();
  await staleEditor.getByRole("button", { name: "Publish changes" }).click();
  await expect(staleEditor.getByRole("alert")).toContainText("changed in another session");
  await staleEditor.getByRole("button", { name: "Edit details" }).click();
  await expect(staleEditor.getByLabel("Description", { exact: true })).toHaveValue("Stale edit");
  await staleEditor.close();
  await visitor.goto(eventUrl);
  await expect(visitor.getByText("Changed event details.")).toBeVisible();
  await page.getByRole("link", { name: /Test troop outing/ }).click();
  await page.getByRole("button", { name: "Unpublish event" }).click();
  await expect(page.getByRole("heading", { name: "Unpublish event?" })).toBeFocused();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Unpublish event" }).click();
  await page.getByRole("button", { name: "Unpublish event" }).click();
  await expect(page.getByRole("status")).toContainText("Event unpublished.");
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Event unavailable" })).toBeVisible();
  await page.getByRole("button", { name: "Delete draft" }).click();
  await expect(page.getByRole("heading", { name: "Delete draft?" })).toBeVisible();
  await page.getByRole("button", { name: "Delete draft" }).click();
  await expect(page.getByRole("status")).toContainText("Draft deleted.");
  await expect(page.getByRole("heading", { name: "No events yet" })).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Announcements" }).click();
  await page.getByRole("link", { name: "New announcement" }).click();
  await page.getByLabel("Title").fill("Test featured notice");
  await page.getByLabel("Announcement", { exact: true }).fill("Approved announcement text.");
  await page.getByRole("checkbox", { name: "Feature on Home" }).check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toContainText("Draft saved");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Feature on Home" })).toBeChecked();
  await page.getByRole("button", { name: "Review & publish" }).click();
  await page.getByRole("button", { name: "Publish announcement" }).click();
  await expect(page.getByText(/Announcement published/)).toBeVisible();
  await expect(page.getByRole("table").getByText("Featured on Home")).toBeVisible();
  await visitor.goto("index.html");
  await expect(visitor.getByText("Pinned", { exact: true })).toBeVisible();
  await visitor.getByRole("link", { name: "Test featured notice" }).click();
  await expect(visitor.getByRole("heading", { name: "Test featured notice" })).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Visit & contact" }).click();
  await page.getByLabel("Public email address").fill("visits@example.test");
  await page.getByLabel("Visiting instructions").fill("Ask about an approved public visit.");
  await page.getByRole("button", { name: "Review public details" }).click();
  await expect(page.getByRole("heading", { name: "Public preview" })).toBeVisible();
  await page.getByRole("button", { name: "Publish visit information" }).click();
  await expect(page.getByText("Visit information updated.")).toBeVisible();
  await visitor.goto("contact.html");
  await expect(visitor.getByRole("link", { name: "visits@example.test" })).toHaveAttribute("href", "mailto:visits@example.test");
  await expect(visitor.getByText("Ask about an approved public visit.")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Signed out" })).toBeVisible();
  await page.goto("admin.html?section=events");
  await expect(page.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin navigation" })).toBeHidden();
});
