# Troop 157 Website

The Woodland website uses HTML, CSS, and JavaScript. The public pages are hosted
on GitHub Pages. Troop leaders can manage events, announcements, and visiting
information through the **Admin sign-in** link in the footer.

## Run locally

Use Node.js 24.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite. The public pages show their empty states
when Firebase is unconfigured. See the [deployment guide](docs/deployment.md)
to run the full site with the Firebase emulators.

## Find your way around

| Area | Files |
| --- | --- |
| Public pages | `index.html`, `events.html`, `announcements.html`, `contact.html` |
| Admin site | `admin.html`, `scripts/admin*.js`, `styles/admin.css` |
| Shared layout and typography | `styles/main.css` |
| Calendar and public content | `scripts/calendar.js`, `scripts/dates.js`, `scripts/public-data.js` |
| Content validation and database access | `scripts/content.js`, `firestore.rules`, `firestore.indexes.json` |

Run `npm run check` to test shared logic and build the static site in `dist/`.
Use `npm run preview` to serve that production build locally. See
[CONTRIBUTING.md](CONTRIBUTING.md) for review and privacy guidelines.
The [team workflow guide](https://docs.google.com/document/d/1143kFEq-XCs4Jw5m1fIkOLPvGM9nk5rPW998a8cHBJU/edit?usp=sharing)
covers branch setup, assignments, and learning resources.

Adults approve public content before publishing it. Keep youth names and
personal contact details, home addresses, school information, private
locations, and member-only documents off the public site. Use a
troop-controlled email address for visiting inquiries.
