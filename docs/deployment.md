# Deploying the Troop 157 website

The public addresses stay at `https://troop157nj.org/`, `/events.html`,
`/announcements.html`, and `/contact.html`. Admin uses `/admin.html`.
The build also works at the GitHub Pages repository path. Its links and
bundled assets use relative URLs.

## Verify locally

Use Node.js 24 and Java 25 for the emulators.

```bash
npm ci
npm run check
npm run test:rules
npx playwright install chromium
npm run test:browser
```

The browser tests serve compiled files at the GitHub Pages repository path
and at a site root. They use temporary test content and Google accounts in
local emulators. To use an installed Chrome instead of downloading Chromium,
set `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` for the browser tests.

For interactive development, run `npm run emulators` in one terminal. Add
`VITE_FIREBASE_EMULATORS=true` to a local `.env.local` and run `npm run dev`
in another terminal. Open the Vite URL on `localhost` and sign in using a
test account in the emulator’s Google window. Open the Emulator Suite UI at
`http://127.0.0.1:4000`, copy the test UID from **Authentication**, then
create `adminAllowlist/<uid>` in **Firestore** with `enabled` set to the
boolean `true`. Sign in again to open the admin pages. The production build
uses the web app config and only enables admin over HTTPS.

## Provision Firebase

1. Create a Firebase project on the Spark plan. Register a Web app and create
   the default Cloud Firestore database in Standard edition and Native mode.
   Choose the Firestore location before putting content into the database.
2. Enable Google in **Authentication → Sign-in method** and provide the
   project's support email. In **Authentication → Settings → Authorized
   domains**, add `troop157nj.org` and any additional hostname where you
   actually serve the admin page. Keep the Firebase Web app’s provided
   `authDomain` for the Google popup.
3. From this repository, use a Firebase project account authorized to deploy
   Firestore rules and indexes. Deploy them before pointing the website at
   the project. Wait for the composite indexes to finish building.

   ```bash
   npx firebase login
   npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
   ```

4. Set the four variables from [.env.example](../.env.example) under
   **GitHub → Repository settings → Secrets and variables → Actions →
   Variables** using the Firebase Web app values. These settings are public
   client configuration. Keep service account keys and other privileged
   credentials outside the browser build and repository. No billing
   upgrade, Cloud Functions, or Firebase Hosting deployment is needed.

[Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) · [Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) · [Deploy Firestore indexes](https://firebase.google.com/docs/firestore/query-data/indexing)

## Publish on GitHub Pages

1. In **Settings → Pages**, switch the publishing source from **Deploy from
   a branch** to **GitHub Actions**. Keep the custom domain
   `troop157nj.org` and its existing DNS. Enable **Enforce HTTPS** once the
   certificate is available. The production admin page requires HTTPS.
2. After the implementation is on `main`, run **Publish Troop 157 website**
   from the Actions tab on that branch. The workflow runs the build and
   uploads only `dist/`. Repeat the workflow for future code changes.
3. Open the custom domain over HTTPS and check Home, Calendar, Announcements,
   Visit & contact, and the footer’s Admin sign-in. Confirm production
   Google sign-in using an approved adult account.

[GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Managing a custom domain and HTTPS](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)

## Approve adults and publish content

1. Have the adult sign in once with their Google account. Firebase creates
   the Auth account, and the website displays **Admin access unavailable**
   until an owner approves it.
2. Confirm the account with troop leadership. In the Firebase console under
   **Authentication → Users**, copy its UID. In **Firestore Database → Data**,
   create the document `adminAllowlist/<uid>` with the boolean field
   `enabled: true`. Applicants cannot grant access from the website. To
   revoke an adult’s access, set `enabled` to false or remove the document.
3. Have the adult sign in again. The admin screens support saving drafts,
   reviewing public changes, publishing, and removing content. Use **Visit
   & contact** to publish the troop-controlled email address and approved
   visiting instructions once leadership supplies them.

Firestore exposes published events and announcements and the approved public
contact fields. The preview step lets adults review names, contact details,
and locations before publication. Events use Eastern dates and times. Events
that end today stay on the upcoming list through the end of the day.
