# Task Management System

A task app anyone can sign up for: Kanban boards, list, calendar, dashboards, shared workspaces, comments, files and a small companion pet.
Vue 3, Vite, Tailwind, Pinia, Firebase (Auth + Firestore), hosted on Vercel. Firebase is loaded from Google's CDN (`src/firebase/sdk.js`).

## How accounts and access work

- Anyone can create an account with a name, email and password, and must confirm the email before using the app.
- Each account gets its own workspace with a **Main board**, which also shows the tasks of every workspace the person is in.
- Only the members of a workspace can see it, its boards, tasks, comments and files. Members are added by the exact email of their account; there is no list of the site's users.
- Roles in a workspace: **Admin**, **Member**, **Viewer**. "Shared control and team chat" gives every member the owner's powers.
- **Site owner**: a `users/{uid}` record with `role: "admin"`. It only opens the Festive events page; it gives no access to other people's work inside the app. (Whoever owns the Firebase project can still read the database in the Firebase console.)

`firestore.rules` enforces all of this. The web settings in `.env` are public by design.

## Set up

1. **Firebase console**: create a project, a **Firestore** database, and switch on **Authentication > Sign-in method > Email/Password**.
2. **Firestore > Rules**: paste the whole of `firestore.rules` and press Publish. Do this again whenever the file changes.
3. **Project settings > Your apps > Web app**: copy the values into a new `.env` file (start from `.env.example`).
4. Run it:

   ```
   npm install
   npm run dev
   ```

5. Create your account in the app and confirm the email.
6. Optional, to manage Festive events: in Firestore open `users/<your id>` and change `role` from `user` to `admin`.

## Deploy on Vercel

1. Push to your own GitHub repository and import it in Vercel.
2. Environment variables: every `VITE_FIREBASE_*` value from `.env`, plus these for desktop pop-ups and deadline reminders:
   - `TMS_SERVICE_ACCOUNT`: the whole service account JSON (Firebase > Project settings > Service accounts). **Secret: never put it in a file in this folder or in Git.**
   - `CRON_SECRET`: any long random text.
   - `REMINDER_UTC_OFFSET_HOURS`: optional, default 8.
3. Deploy, then add the Vercel address in Firebase **Authentication > Settings > Authorized domains**.

## Good to know before sharing it widely

- Files are kept in Firestore (up to 5 MB each), so they count toward its free limits. Watch Firebase > Usage.
- Not built yet: deleting your own account, a privacy policy page, and extra protection against bots (Firebase App Check).

## Tests

See `docs/TESTING.md`. The companion is described in `docs/COMPANION.md`.
