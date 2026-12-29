import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, where, writeBatch } from "firebase/firestore";

const projectId = "demo-troop157";
const google = { email_verified: true, firebase: { sign_in_provider: "google.com" } };
let environment;
let adult;
let visitor;

function announce(status = "draft", revision = 1) {
  const base = { title: "Rules test", body: "Public text", status, revision, updatedAt: serverTimestamp(),
    publishedAt: status === "published" ? serverTimestamp() : null };
  return status === "draft" ? { ...base, featureOnPublish: false } : base;
}

function event(status = "draft", revision = 1) {
  const { featureOnPublish, ...data } = announce(status, revision);
  return { ...data, startDate: "2028-02-29", endDate: "2028-03-01", startTime: "18:00", endTime: "08:00", location: "" };
}

before(async () => {
  environment = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});

beforeEach(async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "adminAllowlist", "approved"), { enabled: true });
  });
  adult = environment.authenticatedContext("approved", google).firestore();
  visitor = environment.unauthenticatedContext().firestore();
});

after(() => environment?.cleanup());

test("only a Google-verified and approved UID can write, even if clients can sign in", async () => {
  const unknown = environment.authenticatedContext("not-on-list", google).firestore();
  const unverified = environment.authenticatedContext("approved", { ...google, email_verified: false }).firestore();
  const password = environment.authenticatedContext("approved", { ...google, firebase: { sign_in_provider: "password" } }).firestore();
  for (const db of [visitor, unknown, unverified, password]) {
    await assertFails(setDoc(doc(db, "events", "outing"), event()));
  }
  await assertSucceeds(getDoc(doc(adult, "adminAllowlist", "approved")));
  await assertFails(getDocs(collection(adult, "adminAllowlist")));
  await assertFails(getDoc(doc(unknown, "adminAllowlist", "approved")));
  await assertFails(setDoc(doc(unknown, "adminAllowlist", "not-on-list"), { enabled: true }));
  await assertFails(setDoc(doc(adult, "adminAllowlist", "not-on-list"), { enabled: true }));
  await assertSucceeds(setDoc(doc(adult, "events", "outing"), event()));
  await environment.withSecurityRulesDisabled((context) =>
    setDoc(doc(context.firestore(), "adminAllowlist", "approved"), { enabled: false }));
  await assertFails(setDoc(doc(adult, "events", "second"), event()));
});

test("visitor queries and direct links enforce published-only data", async () => {
  for (const name of ["events", "announcements"]) {
    const make = name === "events" ? event : announce;
    await assertSucceeds(setDoc(doc(adult, name, "draft"), make()));
    await assertSucceeds(setDoc(doc(adult, name, "published"), make("published")));
    await assertSucceeds(getDoc(doc(adult, name, "draft")));
    await assertFails(getDoc(doc(visitor, name, "draft")));
    await assertFails(getDoc(doc(visitor, name, "missing")));
    await assertSucceeds(getDoc(doc(visitor, name, "published")));
    await assertFails(getDocs(collection(visitor, name)));
    const result = await assertSucceeds(getDocs(query(collection(visitor, name),
      where("status", "==", "published"), orderBy("publishedAt", "desc"), limit(2))));
    assert.deepEqual(result.docs.map((document) => document.id), ["published"]);
  }
  const month = await assertSucceeds(getDocs(query(collection(visitor, "events"),
    where("status", "==", "published"), where("endDate", ">=", "2028-03-01"),
    where("startDate", "<=", "2028-03-31"), orderBy("endDate"), orderBy("startDate"))));
  assert.deepEqual(month.docs.map((document) => document.id), ["published"]);
});

test("rules reject malformed dates, fields, revisions, content status, and unsafe contact writes", async () => {
  for (const attrs of [
    { privateLocation: "private" }, { startDate: "2027-02-29" }, { startDate: "2100-02-29" },
    { endDate: "2028-02-28" }, { endDate: "2028-02-29" }, { startTime: "" }, { endTime: "24:01" },
    { status: "archived" }, { title: "   " }, { body: "a".repeat(3001) }, { revision: 2 },
  ]) await assertFails(setDoc(doc(adult, "events", "invalid"), { ...event(), ...attrs }));
  const contact = { email: "visits+troop@example.test", visiting: "Approved visiting details.", revision: 1, updatedAt: serverTimestamp() };
  await assertFails(setDoc(doc(visitor, "site", "contact"), contact));
  await assertFails(setDoc(doc(adult, "site", "contact"), { ...contact, phone: "private" }));
  await assertFails(setDoc(doc(adult, "site", "contact"), { ...contact, email: "test@example.test?bcc=x" }));
  await assertSucceeds(setDoc(doc(adult, "site", "contact"), contact));
  await assertSucceeds(getDoc(doc(visitor, "site", "contact")));
  await assertFails(getDocs(collection(visitor, "site")));
});

test("publishing and changing the featured notice is atomic, then unpublishing unlocks draft deletion", async () => {
  const pin = doc(adult, "site", "featured");
  const item = doc(adult, "announcements", "first");
  const second = doc(adult, "announcements", "second");
  await assertSucceeds(setDoc(item, announce()));
  await assertFails(setDoc(pin, { announcementId: "first" }));
  await assertFails(setDoc(pin, { announcementId: "missing" }));
  const publish = writeBatch(adult);
  publish.set(item, announce("published", 2));
  publish.set(pin, { announcementId: "first" });
  await assertSucceeds(publish.commit());
  await assertFails(deleteDoc(item));
  await assertFails(setDoc(item, announce("draft", 3)));
  await assertFails(setDoc(item, announce("published", 3)));
  const initialPublished = (await getDoc(item)).data().publishedAt;
  await assertSucceeds(setDoc(item, { ...announce("published", 3), publishedAt: initialPublished }));
  await assertSucceeds(setDoc(second, announce("published")));
  await assertSucceeds(setDoc(pin, { announcementId: "second" }));
  assert.equal((await getDoc(doc(visitor, "site", "featured"))).data().announcementId, "second");
  await assertSucceeds(setDoc(item, announce("draft", 4)));
  await assertSucceeds(deleteDoc(item));
  const unpublish = writeBatch(adult);
  unpublish.set(second, announce("draft", 2));
  unpublish.delete(pin);
  await assertSucceeds(unpublish.commit());
  await assertFails(getDoc(doc(visitor, "announcements", "second")));
  await assertSucceeds(deleteDoc(second));
});
