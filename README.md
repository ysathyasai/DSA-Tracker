# DSA Forge

Don’t count problems. Build mastery.

A React 19 + TypeScript PWA for C++ practice, built with Vite, Tailwind, Recharts and Lucide. The default profile uses Sathya Sai, 150 minutes per day and 900 minutes per rolling week. Change these in **Settings & data → Edit preferences & mastery weights**. Activity starts empty.

## Android APK

The standalone Android edition bundles the practice app for offline use from the first launch. It requires Android 8.0 or newer with an up-to-date Android System WebView. Download the signed APK, open it from Files, and tap **Install**. If Android asks, allow installation from that file manager for this install. No Play Store account, storage permission or network connection is required.

- Use the bottom tabs for Home, Roadmap, Problems and Revisions. The menu opens training, planning and settings. Android Back dismisses a dialog or menu before navigating away.
- **Settings & data → Export JSON** saves version history through Android’s document picker. Choose a private folder. **Import records** previews JSON and CSV files before applying changes. Saving the safety copy is required for changes to existing data. Canceling that save cancels the operation.
- To move work between Android and Windows, export JSON on the source device, transfer it privately, then import on the destination. Finish any mock round or guided review first. The installed APK has its own storage, separate from Chrome. Uninstalling or clearing app data removes local progress.
- This edition has no Internet permission. Google sign-in, live Firebase sync and the Codeforces API are web features. Original problem links open in a browser.

See [Android build and verification](android/README.md) for the source build, signing and test commands.

## Run locally

Use Node 24 and npm. From the directory containing package.json run the following commands.

```sh
npm ci
npm run dev
```

The shell works without Firebase. **Local only** means the current browser profile holds the only copy of that workspace. Use **Export JSON** before switching browsers, clearing site data or changing origin. A guest workspace stays separate from each signed-in account. To move existing guest data to an account, export it before sign-in and import it once after signing in.

Use Ctrl/⌘ K to find a page, topic or record. Press N to log a problem. Log time either on attempts or in separate study sessions to avoid counting the same minutes twice.

## Working with a large library

Problems, scheduled reviews, study activity, import previews and version histories show up to 40 entries per page. Use the page selector to jump ahead. Search and filters cover the entire problem library. Checked problems stay selected across pages and filters until you tag them or choose **Clear selection**.

A local web build without a Firebase project skips the Firebase SDK. The emulator build still uses the synthetic test project. Charts load when you open a page that needs them. Let the service worker finish installing on the first visit before going offline.

## Plan a study week

- **Revisions → Next seven days** groups overdue problems with today. Pick a date to see its problems. The forecast and daily planner use the median of up to five timed reviews per problem. New problems use the median of the latest 15 timed reviews across all problems, or 10 minutes if there is no history.
- **Guided review** fits due problems into a time budget, oldest first. Filter by topic, assisted solves or difficult recall (last grade Again or Hard). Reconstruct the solution before revealing previous code and mistakes. A rating saves a revision and reschedules the problem. Skip leaves the date unchanged. Pause and resume in the same browser and account. Only completed reviews enter sync and backups.
- **Export calendar** downloads a seven-day iCalendar snapshot with an all-day event for each day with reviews. It includes counts and estimates. Problem titles are optional and code is always excluded. Importing the file creates a static calendar copy. Later changes in Forge do not change those events.
- **Dashboard or Daily planner → Study time → Weekly review** compares consecutive seven-day periods. Use the arrows to revisit earlier weeks. Counts reflect recorded attempts, including retries, and separate assisted and independent results. The recommendation uses the selected week's data. **Save report** downloads a text summary without solution code.

## Mock rounds

Open **Training → Mock rounds** to practise offline with eight built-in problems. Choose a single interview question or scan three contest questions before choosing the order. Each contest includes an easy problem and hides difficulty until review. Set the timer from 1 to 180 minutes.

1. Write your plan, predict the outputs of three cases, draft your C++17 solution and estimate its cost. The app checks the predictions. You assess whether you solved the problem and record any outside help. Revealing a hint marks the attempt as assisted.
2. The countdown continues if you navigate away or reload. The draft stays in the current browser and account. Return from the reminder on any other page. At expiry you can still mark your results.
3. Choose **Finish round** to save the results, notes, timing and code in Contests. Completed rounds use the normal sync queue and JSON backup. Finish before clearing browser data or exporting to another device. Avoid running the focus timer alongside a round.
4. Replay the reference algorithm one step at a time. Change the input to test up to 24 integers. Use **Schedule revision** to review and save a new tracker entry, or **Log mistake** to carry incorrect predictions into the journal. Leave the tracker time blank to count the round only once.
5. The retry queue uses your latest round for each problem. An unaided solve with three correct predictions clears the problem from the queue.

## Connect a Spark project

1. Create or select a dedicated project on the no-cost **Spark** plan in [Firebase Console](https://console.firebase.google.com/). Leave billing disabled. Select classic Firebase Hosting.
2. In Authentication → Sign-in method enable Google, select a support email and save. In Settings → Authorized domains include the project's Hosting domain. Add localhost if using Google login during local development.
3. In Firestore Database create the default database in Standard edition, Native mode, choose a region, and start in production mode. Deployment applies the owner-only rules in this repository.
4. In Project settings → General register a web app. Set `VITE_FIREBASE_PROJECT_ID` for deployment. When a project has several web apps, select one with `VITE_FIREBASE_APP_ID`. The release script retrieves the public web configuration for the build. To run a connected development build, set all four public values in .env.local using [.env.example](.env.example). Keep private keys, service account files and Firebase CLI credentials outside the project.
5. Sign in with `npx firebase login` through the official Google flow. The release account needs read access to the web app, billing association, Authentication configuration and Firestore database metadata, plus deployment permissions for Hosting, rules and indexes.

| Firebase web field | Build variable |
| --- | --- |
| projectId | VITE_FIREBASE_PROJECT_ID |
| appId | VITE_FIREBASE_APP_ID |
| apiKey | VITE_FIREBASE_API_KEY |
| authDomain | VITE_FIREBASE_AUTH_DOMAIN |

## Release and install

Run `npm run deploy:check` for a read-only check. Without a project ID, discovery requires exactly one accessible active project named DSA Forge. The check verifies the billing association, registered web app, authorized Hosting domain, Google provider and default Native mode Standard edition Firestore database. It stops if billing is enabled, a billing account is attached, a check fails or local settings conflict with the registered app. The check makes no billing changes. The CLI's authenticated HTTP client is an internal module, so recheck this integration when updating firebase-tools.

Run `npm run deploy` for the explicitly selected project. The release repeats the checks, builds the PWA with the verified public configuration, rechecks billing, then deploys Firestore rules, indexes and classic Hosting. It compares the public root and every built file byte for byte, including the manifest, worker and hashed bundles. The emulator build lives in dist-emulator and Hosting serves dist. On a restricted network, allow the Firebase management APIs, the read-only check at cloudbilling.googleapis.com, and the exact project Hosting and Auth domains.

Open the verified HTTPS site online once. In **Settings & data** choose **Sign in with Google**. Use the same account on both devices. Check for **Synced**, add one record from each device and verify both copies. Then test an offline edit, reconnect, and check the other device before relying on cloud backup. The public app shell contains no study records.

- **Windows 11** — Use the install icon in Chrome or Edge's address bar.
- **Android** — Open Chrome's menu and choose **Install app** or **Add to Home screen**.
- **iPhone** — In Safari choose **Share → Add to Home Screen**.

The install control is browser-dependent. The worker caches compiled assets, icons and fonts. External problem pages and remote APIs still require connectivity. Save a problem statement in the tracker for offline practice.

## Records, sync and recovery

Dexie stores a separate IndexedDB database per account. Each immutable operation includes a record ID, operation UUID, device ID, parent versions, revision, timestamp, deletion flag and record content. A local transaction commits the change and its pending flag together. Firestore stores operations under users/{uid}/events/{operationId}. Authenticated owner-only rules also protect the parent account document. Upload transactions check existing IDs before creating records. The listener uses a server timestamp cursor and advances it after local persistence. A fresh client downloads the retained history. Concurrent edits become competing versions. IndexedDB uses the browser's origin and profile isolation. Signing out retains the local cache for a later sign-in on that device.

- **Sync failure** — The pending operations remain in IndexedDB. Reconnect, check Firebase access and quotas, then use **Sync now**. The client retries failed sync after 30 seconds.
- **Conflicts** — In **Settings & data → Conflicts**, inspect each version. Select one, combine differing fields where needed and save. The new version points to all compared parents. The history keeps both originals.
- **Backups** — **Export JSON** includes the current workspace's record history, revisions, settings, deletions and conflicts. Use **Import records**, choose a file, review the preview and confirm. A version already present is skipped. If the record was subsequently deleted, use **Recovery** to reactivate an earlier version. CSV exports current records. Importing accepted submissions via CSV, generic JSON or the Codeforces API gives no automatic independent credit.
- **Legacy files** — The importer recognizes version 1 JSON or a data envelope with problems, attempts, revisions, contests, notes, sessions, mistakes, drills, topics and study settings. It accepts nested attempts and revisionHistory. Check the preview and keep the original. The migration tests use a representative fixture. Exact compatibility with other v1 shapes needs a real export.
- **Erase cloud records** — Allow all devices to sync. Use **Delete cloud data**, review the scope, type DELETE and confirm. Save the download. A reset marker prevents previously synchronized devices from re-uploading old versions. Use **Retry old data cleanup** if interrupted. After cleanup, export any unsynced work on each device and clear the old cache in Recovery. The Google identity and reset marker remain.
- **File safety** — Backups include code, notes and other private content in plain text. Store them privately. A browser may evict offline storage. Keep independent backups.

## Imports and study metrics

CSV files need headers and a title or name. Choose the file category before selecting a file. For example, a college assessment file can use this header.

```csv
title,date,platform,rank,percentile,score,maximum,participants,attempted,solved,wrong,missed,lost,wasted
```

Use YYYY-MM-DD dates. Problems support title, platform, external, url, difficulty, topic, tags, status, date, code, approach, time, space and next. Public Codeforces import fetches up to 100 recent submissions and consolidates duplicate problems, preferring accepted results. Browser cross-origin rules and API limits apply. LeetCode, CodeChef, HackerRank and GitHub use file import or manual entry.

Topic mastery combines independent solving, difficulty, recall, retention, pattern recognition, complexity, optimization and active days. Open a topic to inspect factor values and weights. The weighted score is capped at 79 until a hard independent solve and three successful reviews. The four positive stages begin at 1, 25, 55 and 80 percent. These are study heuristics. Review intervals are 1, 3, 7, 14, 30, 60 and 90 days. Again resets, Hard steps back, Good advances one stage and Easy advances two.

## Free-plan constraints

This project uses Google authentication, Firestore and classic Hosting. It has no paid API, Cloud Functions or billing activation step. Free-tier usage is capped. Reads include the initial history, listener results, reconnects, rule checks and transaction lookups. Every version uses storage. A new account device can be expensive to initialize after years of use. The app limits individual changes to 850 KB. Hosting assets use download bandwidth. Quota exhaustion can pause cloud writes or hosting. Check current limits and usage in the console before release. The build environment blocked live pricing verification.

[Firebase pricing](https://firebase.google.com/pricing) · [Firestore quotas](https://firebase.google.com/docs/firestore/quotas) · [Hosting quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing)

## Verification

```sh
npm test
npm run lint
npm run build
npm run test:e2e
npm run test:cloud
```

The Playwright configuration uses system Chromium if available. Otherwise install it with `npx playwright install chromium`. Run the cloud command in Bash with Java compatible with the Firebase CLI. It starts demo-forge Auth and Firestore emulators, exercises security rules and runs a separate production-optimized browser build with emulator-only test login. Ports 9099, 8181, 4173 and 4174 must be available.

In this workspace the normal emulator download was blocked. The rules and cloud browser tests ran with Google's checksum-verified Cloud SDK Firestore emulator 1.23.0 on Java 25 and the Firebase CLI Auth emulator. The suite used 1440, 810 and 390 pixel Chromium viewports, including two independent signed-in contexts. Live Google sign-in, real-device installation, production Firebase sync, the public Codeforces API and external practice links still require live verification.
