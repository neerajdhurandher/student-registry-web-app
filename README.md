# Student Registry Web

A desktop-friendly Next.js / React / TypeScript companion to the Android Student Registry. Google sign-in and Firestore are the only authentication and data services. Includes school selection, a searchable student table, age and class filters, add/edit forms, complete details, and confirmed deletion.

## Run locally

Requires Node.js 24 or newer.

```sh
npm install
cp .env.example .env.local
# Fill in the Firebase web app configuration.
npm run dev
```

Open http://localhost:3000. Use the **same Firebase project as Android**. In Firebase Console:

1. Register a web app and copy its configuration into `.env.local` using the keys in [.env.example](./.env.example). These are public Firebase client identifiers, not service-account credentials. Never put service-account secrets in this app.
2. Enable Authentication > Sign-in method > Google.
3. Add `localhost` and your deployed hostname to Authentication > Settings > Authorized domains.
4. Enable Cloud Firestore. Existing school documents must have a `teachers` array containing the signed-in Google email (exact match). Missing `isActive` means active, matching Android. Inactive schools are excluded. No school is automatically created and teachers cannot self-assign access.
5. Review [firestore.rules](./firestore.rules) against existing production rules **before deploying**. Deploy to a test project first; these rules deliberately do not authorize Android school-administration operations or other collections. Preserve your existing trusted administrator rules when integrating. Never use unrestricted test-mode rules with real student data.

Without configuration the login page displays a setup error; it does not invent demo records or claim to connect. Firebase login and live data cannot be verified until a configured project and authorized Google account are available.

## Shared Android schema

Reads the existing top-level `schools` and `students` collections:

- `schools/{schoolId}`: `name`, `address`, `teachers: string[]`, optional `isActive`, `students: string[]`, numeric `updatedAt`.
- `students/{studentId}`: `id`, `schoolId`, `teacherId` (teacher **email**, matching Android), `name`, numeric `age`, `birthday` (`YYYY-MM-DD` or empty), `contact`, `email`, `notes`, numeric millisecond `updatedAt`.
- All optional Android family, admission, identity, class, section, stream and bank fields are supported. Legacy `parentContact` is read as `fatherPhone` when needed. Updates merge with the existing document so unknown Android fields are preserved.

Access is school-scoped: assigned teachers can manage students in their active schools, not students from other schools. School membership changes are administrator-only. Saves/deletes use online Firestore transactions and update the school's student ID array atomically. A stale edit/delete fails explicitly rather than overwriting a newer version.

**Important Android sync limitation:** the current Android `CloudSyncService.syncSchool` deletes cloud students absent from its local Room database and uploads all local students. Therefore, an Android device with stale local records can delete web-created students, restore web-deleted students, or overwrite web edits. Before using both apps in production, change Android sync to merge per-record updates and use deletion tombstones/version conflict handling rather than replace the cloud list. Refreshing Android from Firestore before sync reduces risk but is not a complete concurrency fix. This web repository does not modify the Android repository.

## No browser persistence

- Firebase Auth uses `inMemoryPersistence`: no localStorage, sessionStorage, IndexedDB, or auth cookies are used to persist the login.
- Firestore explicitly uses `memoryLocalCache`; student data is never persisted to browser storage by this app.
- Refreshing or closing the page loses the app's login session; sign in again. Google may independently remember your Google account.
- This is an online app, not an offline-first app. Offline writes are rejected rather than queued as successful saves.

Routes: `/login/`, `/students/`, `/students/new/`, `/students/view/?id={id}`, `/students/edit/?id={id}`. Student IDs are URL-encoded query parameters so GitHub Pages can serve every page without a server or prebuilding private records. The former `/students/{id}` and `/students/{id}/edit` URLs are no longer supported. Search is in-memory over the authorized school's live query results.

`/support` is public (no sign-in) and holds About, Privacy Policy (`/support/#privacy-policy`) and Contact. Its sidebar shows a sign-in link when signed out and the current profile when signed in. Edit it in [src/app/support/page.tsx](./src/app/support/page.tsx), including the placeholder `contactEmail`, and keep the policy and its date in step with any change to data handling.

## Validation and production

```sh
npm test
npm run test:rules # Requires Java 21+; runs against an isolated demo Firebase emulator.
npm run typecheck
npm run build
```

The app exports static HTML and assets to `out/`; it does not need a Next.js server. Use `npm run dev` locally, not `npm start` (which requires server output).

### GitHub Pages deployment

[.github/workflows/deploy.yml](./.github/workflows/deploy.yml) builds and deploys on pushes to `main`, or can be run manually from Actions on `main`. It uses Node.js 24, validates Firebase configuration, runs tests and typechecking, builds the static app, checks the exported routes, and deploys `out/`.

Before merging:

1. In repository **Settings > Pages**, set **Source** to **GitHub Actions**, not **Deploy from a branch** (which previously rendered the README with Jekyll).
2. In **Settings > Secrets and variables > Actions**, add these repository secrets from your Firebase **web app** configuration: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID`. The workflow fails explicitly if any is absent. These client identifiers are embedded in the public JavaScript; never use service-account credentials.
3. In Firebase Authentication's authorized domains, add `neerajdhurandher.me` (and the GitHub Pages hostname if used).
4. Allow the workflow to deploy to the `github-pages` environment if environment protection rules require approval.

CI sets `NEXT_PUBLIC_BASE_PATH=/student-registry-web-app`; local development defaults to no base path. The deployed support policy is `https://neerajdhurandher.me/student-registry-web-app/support/#privacy-policy`. Changing the repository/deployment path requires updating the workflow's base path. Firebase rules are deployed separately, not by this workflow.

To reproduce the Pages build locally with your `.env.local` configuration:

```sh
NEXT_PUBLIC_BASE_PATH=/student-registry-web-app npm run build
```

The add/edit form mirrors Android's `validateStudentForm` and `AddEditStudentScreen`: the same messages, a required date of birth with auto-calculated age (3-120), digits-only phone (10), Aadhaar/APPAR (12), PEN (11) and admission-number inputs, a 2-character uppercase section, Class 1-12 and stream dropdowns (stream required and kept only for classes 11/12), blood group, name, bank, email and 300-character notes checks. Errors appear once a field has a value or after a save attempt. Advanced personal fields are optional: collect only what your school needs and restrict access appropriately.

The gRPC dependency is overridden to its patched 1.x release because Firebase currently pins an older, vulnerable version. Recheck this override when upgrading Firebase.