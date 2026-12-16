# DSA Forge

Don’t count problems. Build mastery.

A React 19 + TypeScript PWA for C++ practice, built with Vite, Tailwind, Recharts and Lucide. The default profile uses Sathya Sai, 150 minutes per day and 900 minutes per rolling week. Change these in **Settings & data → Edit preferences & mastery weights**. Activity starts empty.

## Run locally

Use Node 24 and npm. From the directory containing package.json run the following commands.

```sh
npm ci
npm run dev
```

The shell works without Firebase. **Local only** means the current browser profile holds the only copy of that workspace. Use **Export JSON** before switching browsers, clearing site data or changing origin. A guest workspace stays separate from each signed-in account. To move existing guest data to an account, export it before sign-in and import it once after signing in.

Use Ctrl/⌘ K to find a page, topic or record. Press N to log a problem. Log time either on attempts or in separate study sessions to avoid counting the same minutes twice.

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
4. In Project settings → General register a web app. Copy the public web configuration into the matching variables in .env.local or the cloud environment. Use the names from [.env.example](.env.example). Vite includes these values in the browser build. Keep private keys, service account files and Firebase CLI credentials outside the project.
5. Authenticate the CLI in a terminal with `npx firebase login` or `npx firebase login --no-localhost` on a remote machine. Complete the Google flow on your own device. Verify the target with `npx firebase projects:list`. The account must be able to list web apps and deploy Hosting, rules, and indexes.

| Firebase web field | Build variable |
| --- | --- |
| projectId | VITE_FIREBASE_PROJECT_ID |
| appId | VITE_FIREBASE_APP_ID |
| apiKey | VITE_FIREBASE_API_KEY |
| authDomain | VITE_FIREBASE_AUTH_DOMAIN |

## Release and install

Run `npm run deploy` from the repository after configuring the project. The script checks the web configuration and CLI access, builds the production site, deploys Firestore rules, indexes and Hosting, then compares the public index, manifest and worker against the build. It targets the default Hosting site named for the project ID. For a restricted cloud environment allow the project's exact Hosting and Firebase Auth domains. The emulator build lives in dist-emulator and Hosting serves dist.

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

Install the test browsers with `npx playwright install chromium firefox` before running the browser suites. The local suite uses port 4173 and tests Chromium at 1440, 810 and 390 pixel widths. It prefers system Chromium when available.

Run `npm run test:cloud` in Bash with Java 21 and ports 9099, 8181 and 4174 available. The pull request workflow runs the same command with synthetic accounts in the `demo-forge` Auth and Firestore emulators. It checks Firestore rules, builds in emulator mode and tests synchronization. The cross-browser test resets cloud data in Firefox while Chromium is offline, restores the pending work from a JSON backup in a separate guest profile and checks that both signed-in browsers sync only new records after recovery.

These tests do not cover live Google sign-in, real-device installation, production Firebase sync, the public Codeforces API or external practice links.
