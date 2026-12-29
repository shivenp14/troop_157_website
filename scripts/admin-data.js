import { GoogleAuthProvider, connectAuthEmulator, getAuth, onIdTokenChanged, signInWithPopup, signOut } from "firebase/auth";
import { collection, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp } from "firebase/firestore/lite";
import { emptyVisit } from "./content.js";
import { compareEvents } from "./dates.js";
import { connectFirebase, emulator, readWithTimeout } from "./firebase-config.js";

const record = (snapshot) => snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;

function requireCurrent(snapshot, revision) {
  if ((snapshot.data()?.revision ?? 0) !== revision) {
    const error = new Error("This item was changed in another session. Reload the editor before applying changes.");
    error.code = "editor-conflict";
    throw error;
  }
}

export function createAdminData() {
  const { app, db } = connectFirebase("website-admin");
  const auth = getAuth(app);
  if (emulator) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const featured = doc(db, "site", "featured");
  const contact = doc(db, "site", "contact");

  return {
    watchAuth: (callback) => onIdTokenChanged(auth, callback),
    signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return signInWithPopup(auth, provider);
    },
    signOut: () => signOut(auth),
    async isApproved(user) {
      if (!user.emailVerified) return false;
      try {
        const access = await readWithTimeout(getDoc(doc(db, "adminAllowlist", user.uid)));
        return access.data()?.enabled === true;
      } catch (error) {
        if (error.code === "permission-denied") return false;
        throw error;
      }
    },
    async hasContent() {
      const snapshots = await Promise.all(["events", "announcements"].map((name) =>
        readWithTimeout(getDocs(query(collection(db, name), limit(1))))));
      return snapshots.some((snapshot) => !snapshot.empty);
    },
    async items(name) {
      const requests = [getDocs(collection(db, name))];
      if (name === "announcements") requests.push(getDoc(featured));
      const [snapshot, pin] = await Promise.all(requests.map(readWithTimeout));
      const entries = snapshot.docs.map(record);
      entries.sort(name === "events" ? compareEvents :
        (first, second) => second.updatedAt.toMillis() - first.updatedAt.toMillis() || first.title.localeCompare(second.title));
      return { entries, pinned: pin?.data()?.announcementId };
    },
    async item(name, id) {
      const requests = [getDoc(doc(db, name, id))];
      if (name === "announcements") requests.push(getDoc(featured));
      const [snapshot, pin] = await Promise.all(requests.map(readWithTimeout));
      const item = record(snapshot);
      return { item, pinned: pin?.data()?.announcementId === id };
    },
    newId: (name) => doc(collection(db, name)).id,
    saveItem(name, id, expectedRevision, values, status, pinPreference) {
      const item = doc(db, name, id);
      return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(item);
        requireCurrent(snapshot, expectedRevision);
        const previous = snapshot.data();
        const pin = name === "announcements" ? await transaction.get(featured) : null;
        const pinned = pin?.data()?.announcementId === id;
        const revision = expectedRevision + 1;
        const data = {
          ...values, status, revision, updatedAt: serverTimestamp(),
          publishedAt: status === "published" ?
            previous?.publishedAt ?? serverTimestamp() : null,
        };
        if (name === "announcements" && status === "draft") data.featureOnPublish = pinPreference === true;
        transaction.set(item, data);
        if (name === "announcements" && status === "published" && pinPreference === true && !pinned) {
          transaction.set(featured, { announcementId: id });
        } else if (pinned && (status === "draft" || pinPreference === false)) {
          transaction.delete(featured);
        }
        return revision;
      });
    },
    removeDraft(name, id, revision) {
      const item = doc(db, name, id);
      return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(item);
        requireCurrent(snapshot, revision);
        if (snapshot.data()?.status !== "draft") throw new Error("Only drafts can be deleted.");
        transaction.delete(item);
      });
    },
    async visit() {
      const snapshot = await readWithTimeout(getDoc(contact));
      return snapshot.data() ?? { ...emptyVisit, revision: 0 };
    },
    saveVisit(revision, values) {
      return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(contact);
        requireCurrent(snapshot, revision);
        transaction.set(contact, { ...values, revision: revision + 1, updatedAt: serverTimestamp() });
      });
    },
  };
}
