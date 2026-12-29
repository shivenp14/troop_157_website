import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore/lite";
import { emptyVisit, itemIdPattern } from "./content.js";
import { compareEvents } from "./dates.js";
import { configured, connectFirebase, readWithTimeout } from "./firebase-config.js";

// A separate app never loads Auth. Public detail and list reads always use visitor rules.
const db = configured ? connectFirebase("public-site").db : null;
const published = () => where("status", "==", "published");
const record = (snapshot) => ({ ...snapshot.data(), id: snapshot.id });

export async function readPublicItem(name, id) {
  if (!db || !itemIdPattern.test(id)) return null;
  try {
    const snapshot = await readWithTimeout(getDoc(doc(db, name, id)));
    return snapshot.exists() && snapshot.data().status === "published" ? record(snapshot) : null;
  } catch (error) {
    // Rules deliberately make missing and draft documents indistinguishable.
    if (error.code === "permission-denied") return null;
    throw error;
  }
}

export async function publicAnnouncements(maximum) {
  if (!db) return [];
  const constraints = [published(), orderBy("publishedAt", "desc")];
  if (maximum) constraints.push(limit(maximum));
  const snapshot = await readWithTimeout(getDocs(query(collection(db, "announcements"), ...constraints)));
  return snapshot.docs.map(record);
}

export async function publicFeatured() {
  if (!db) return null;
  const feature = await readWithTimeout(getDoc(doc(db, "site", "featured")));
  const id = feature.data()?.announcementId;
  return id ? readPublicItem("announcements", id) : null;
}

export async function publicEvents({ from, through, before } = {}) {
  if (!db) return [];
  const constraints = [published()];
  if (before) constraints.push(where("endDate", "<", before), orderBy("endDate", "desc"));
  if (from) constraints.push(where("endDate", ">=", from), orderBy("endDate"));
  if (through) constraints.push(where("startDate", "<=", through), orderBy("startDate"));
  const snapshot = await readWithTimeout(getDocs(query(collection(db, "events"), ...constraints)));
  return snapshot.docs.map(record).sort(before ? (first, second) =>
    second.endDate.localeCompare(first.endDate) || compareEvents(second, first) : compareEvents);
}

export async function publicVisit() {
  if (!db) return emptyVisit;
  const snapshot = await readWithTimeout(getDoc(doc(db, "site", "contact")));
  return snapshot.data() ?? emptyVisit;
}

export async function upcomingPreview(today) {
  if (!db) return [];
  const events = collection(db, "events");
  const ongoing = query(events, published(), where("endDate", ">=", today),
    where("startDate", "<", today), orderBy("endDate"), orderBy("startDate"));
  const upcoming = query(events, published(), where("startDate", ">=", today),
    orderBy("startDate"), orderBy("startTime"), limit(2));
  const snapshots = await Promise.all([ongoing, upcoming].map((request) => readWithTimeout(getDocs(request))));
  return snapshots.flatMap((snapshot) => snapshot.docs.map(record)).sort(compareEvents).slice(0, 2);
}
