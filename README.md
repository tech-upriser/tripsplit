# TripSplit

**TripSplit** is a collaborative group trip planning and expense-sharing web application built with Next.js App Router, TypeScript, Tailwind CSS, Firebase Authentication, and Cloud Firestore.

Plan routes together, invite friends privately by `@TripSplitID` or WhatsApp, log shared expenses in integer minor units, calculate accurate running balances, and settle up in the fewest payments.

---

## Main Features

- **Authentication & Unique TripSplit IDs**: Email/password sign-up, sign-in, password reset, persistent Firebase sessions, and unique immutable public TripSplit IDs (such as `@shreya_4k8p`) stored separately from private account records.
- **Privacy-First Friend Discovery**: Exact-ID lookup on `publicProfiles/{handle}` finds registered travellers without exposing email addresses or allowing user directory enumeration.
- **In-App Trip Invitations & Notifications**: Trip Admins can send and cancel Firestore-backed invitations; recipients see a live pending badge on the notification bell and can **Accept** (atomically creating their membership and updating trip counters) or **Decline**.
- **WhatsApp Invitations for Unregistered Friends**: When a friend is not on TripSplit yet, Admins can share a pre-filled WhatsApp invite (`https://wa.me/?text=...`) containing the trip's six-character join code and link. Signing up or logging in through that link automatically redeems the invite and opens the trip.
- **Trip Creation Wizard**: Step-by-step creation of trip dates, base currency, stop-by-stop route itinerary, travel modes, and cover imagery.
- **Membership Lifecycle & Eligibility**: Active and former traveller tracking (`joined` / `left`), join/leave date eligibility windows for expenses, and Admin-only fixed-expense overrides.
- **Real-Time Shared Expenses**: Equal and exact splitting using integer minor units (supporting 0-, 2-, and 3-decimal currencies without floating-point rounding drift).
- **Balances, Settlements & Reporting**: Zero-sum balance reconciliation, simplified debt settlement plan, optimistic concurrency version guards against stale payment plans, settlement recording and voiding, and category/daily spending charts.
- **Hardened Firestore Security Rules**: Role- and membership-based access control, strict public/private profile isolation, non-member isolation, closed-trip write locks, and atomic trip version enforcement.

---

## Technology Stack

- **Framework**: Next.js 16 (App Router, Turbopack) + React 19
- **Language**: TypeScript 5.7
- **Styling & UI**: Tailwind CSS v4, shadcn/ui, Base UI, Lucide icons, Sonner toasts
- **Backend & Persistence**: Firebase Authentication & Cloud Firestore
- **Testing**: Vitest (financial, membership & social invitation unit tests) + `@firebase/rules-unit-testing` with Firebase Firestore Emulator
- **Deployment**: Vercel

---

## Architecture Overview

```
app/                        # Next.js App Router pages, layouts, loading & error boundaries
├── page.tsx                # Public landing page
├── home/                   # Authenticated home dashboard (+ ?join=CODE auto-redemption)
├── trips/                  # Journeys list, /trips/new wizard, /trips/[tripId] workspace
├── activity/               # Cross-trip activity feed
├── profile/                # User profile (@TripSplitID, copy ID, edit display name)
├── error.tsx               # Route error boundary
├── global-error.tsx        # Root error boundary
└── not-found.tsx           # 404 page

components/                 # Modular UI components
├── app-shell/              # Responsive sidebar, sticky header, notifications bell, profile menu
├── auth/                   # Auth modal dialog (with optional @TripSplitID) & session provider
├── dashboard/              # Live trips, join-trip dialog, balances summary
├── landing/                # Marketing landing sections
├── profile/                # Profile identity card, copy ID, display-name editor & sign-out
├── trips/new/              # Multi-step trip creation wizard
└── trips/workspace/        # Live Firestore workspace (Overview, Itinerary, Expenses, Balances, Report, People)

lib/
├── auth/                   # Firebase Auth service & invite intent persistence
├── data/                   # Firestore repositories (trip-service, invitation-service, expense-repository, member-service, user-profile-repository)
├── firebase/               # Firebase client initialization & env validation
├── trips/                  # Pure domain engines (expenses, balances, settlements, report, membership, user-id, whatsapp)
├── types/                  # Shared TypeScript domain contracts
└── validation/             # Form & invite code validators

tests/                      # Vitest automated unit & property-based test suites
└── rules/                  # Firebase Emulator Firestore security rules tests
```

---

## Privacy & Firestore Data Model

| Collection | Visibility | Purpose & Privacy Rules |
| --- | --- | --- |
| `users/{uid}` | Owner only (`request.auth.uid == uid`) | Private account document containing `email`, `displayName`, `photoURL`, immutable `handle`, and `tripSplitId`. Never readable by other users. |
| `publicProfiles/{handle}` | Signed-in exact `get` only (`list: false`) | Public friend-discovery index keyed by lowercase `handle`. Contains **only** `uid`, `handle`, `tripSplitId`, `displayName`, `photoURL`, and timestamps — email fields and reserved handles are forbidden by `firestore.rules`. |
| `handleClaims/{handle}` | Exact `get` only (`list: false`) | Zero-PII handle reservation index (`{ claimed: true, createdAt }`) enabling pre-signup availability checks without exposing user profile fields or allowing enumeration. |
| `tripInvitations/{tripId}_{recipientUid}` | Recipient & Trip Admin only | Deterministic invitation records (`pending`, `accepted`, `declined`, `cancelled`). Prevents duplicate pending invites and stores no email addresses. |
| `trips/{tripId}` & `trips/{tripId}/members/{uid}` | Trip participants (`joined`/`left`) | New trips and memberships store `name` and `tripSplitId` only — `firestore.rules` blocks writing `email`, `createdByEmail`, or `plannedInviteEmails` to newly created documents. Legacy documents remain readable and updatable without breaking existing trips. |
| `inviteCodes/{CODE}` | Signed-in exact `get` only (`list: false`) | Active 6-character codes used by WhatsApp and link-based trip invitations. |

### Safe Legacy Email Cleanup (Optional Manual Migration)

Existing trips and member records created prior to the privacy-first update may still contain legacy `createdByEmail`, `plannedInviteEmails`, or `members/{uid}.email` fields. The UI never renders those fields, and `firestore.rules` preserves read/update compatibility for older trips without running any automatic destructive migration.

If an operator later wants to scrub legacy email fields from older Firestore documents after taking a backup:
1. Export a Firestore backup (`gcloud firestore export ...`).
2. Run a one-off Firebase Admin SDK script targeting `trips` and `trips/{tripId}/members` using `FieldValue.delete()` on `createdByEmail`, `plannedInviteEmails`, and `email` (never touching `users/{uid}`).
3. Backfill `handleClaims/{handle}` from existing `publicProfiles/{handle}` documents if any accounts predate `handleClaims` (accounts also self-backfill automatically on their next login).

### Firestore Indexes

The live queries on `tripInvitations` use equality filters only (`recipientUid == uid && status == 'pending'` and `tripId == tripId && status == 'pending'`) with client-side timestamp sorting, so no manual composite indexes are required to start using in-app invitations immediately. `firestore.indexes.json` is kept in sync for deployment via `firebase deploy --only firestore:rules,firestore:indexes`.

---

## Local Installation & Setup

### Prerequisites
- **Node.js** 20.19+ or 22 LTS (CI uses Node 22)
- **pnpm** 12.9.1 (declared in `package.json` `packageManager`, enabled via `corepack enable`)
- **Java 21** (or Java 17+, required only for running the local Firebase Firestore Emulator)
- **Firebase CLI** (`npm install -g firebase-tools`) for emulator testing and deploying rules

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials from the Firebase Console (**Project Settings → Your apps → Web app**):

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Auth domain (`<project>.firebaseapp.com`) |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase Web App ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Optional | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Optional | Firebase Cloud Messaging sender ID |

> **Security note:** Never commit `.env.local` or service account keys. All `NEXT_PUBLIC_FIREBASE_*` keys are scoped browser client identifiers; data security is enforced strictly by `firestore.rules`.

### 3. Enable Firebase products

In the Firebase Console for your project:
1. Enable **Authentication → Email/Password** sign-in provider.
2. Create a **Cloud Firestore** database.
3. Deploy security rules and indexes:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

---

## Running the Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Live Trip Editing & Shared Itinerary

The Trip Admin can update the trip name, route endpoints, travel dates, description, and cover settings while the trip is active. The trip's base currency is fixed at creation so existing expenses and settlements remain consistent.

The shared **Itinerary** tab supports adding, editing, removing, and reordering intermediate stops. Each stop can store arrival/departure times, stay duration, notes, and the travel mode to the next stop. Route changes are written to Firestore together with the trip revision, so other active or former participants can see the saved route while only the Admin can change it.

The Admin can close a trip from **Report** after travel is complete and reopen it when necessary. Closing locks trip details, itinerary changes, and new expense changes; reopening restores the active editing flow. Firestore security rules enforce the Admin role, active-trip requirement, and atomic trip revision update independently of the UI. Stale edits are rejected and must be reviewed against the latest trip state before retrying.

Manual Milestone 1 checks (use two signed-in browser profiles connected to the Firestore Emulator):

1. Create a trip as User A and join it as User B. Open the same trip in both sessions.
2. As User A, edit the trip name/dates and save. Verify User B sees the updated values without recreating the trip.
3. Add an intermediate stop, edit its arrival/departure, stay duration, notes, and travel mode, then reorder and remove a stop. Verify the same ordered route appears for User B after refresh.
4. As User B, confirm the itinerary and trip settings are read-only. Attempt a direct Firestore write in the emulator rules tests and confirm it is denied.
5. Open the details dialog or a stop editor in one session, save a change from the other session, then submit the stale form. Confirm the stale write is rejected instead of overwriting the newer revision.
6. Close the trip as User A. Confirm trip details and itinerary editing are locked and members cannot update trip settings or stops. Reopen it as the Admin and verify editing is available again.
7. Attempt to change the base currency after creation and confirm it remains locked.

---

## Running Tests & Checks

### Unit tests (offline, no Firebase required)

Covers expenses, balances, settlements, membership eligibility, reporting, TripSplit public IDs, WhatsApp invite links, and invite intent survival:

```bash
pnpm test
```

Watch mode during development:

```bash
pnpm test:watch
```

### TypeScript type checking

```bash
pnpm exec tsc --noEmit
```

### Firestore security rules tests (Firebase Emulator)

Requires **Java 17+** and the **Firebase CLI**. All rules tests run strictly against the local emulator and never connect to production Firebase:

```bash
pnpm test:rules
```

To start the interactive local Firebase Emulator Suite (Auth + Firestore + Emulator UI on port `4000`):

```bash
firebase emulators:start --only auth,firestore
```

---

## Production Build & Vercel Deployment

### Local production build check

```bash
NODE_ENV=production pnpm build
pnpm start
```

### Deploying to Vercel

1. Import the GitHub repository in Vercel.
2. Set the build command to `pnpm build` (or default Next.js preset).
3. Add all `NEXT_PUBLIC_FIREBASE_*` environment variables in **Vercel Project Settings → Environment Variables** for Production and Preview environments.
4. Deploy `firestore.rules` and `firestore.indexes.json` to your Firebase project before opening traffic.
5. Add your Vercel deployment domain to **Firebase Console → Authentication → Settings → Authorized domains**.

---

## Manual End-to-End Multi-Account Verification Checklist

Use two or three separate browser profiles/incognito sessions connected to your Firebase test project or local Auth/Firestore emulators:

1. **TripSplit ID & Profile (User A + User B)**: Sign up User A (optional custom `@TripSplitID`) and User B (auto-generated `@TripSplitID`) → open `/profile` on each → confirm avatar, display name, `@TripSplitID`, **Copy TripSplit ID**, and **Edit profile** work and that private email addresses do not appear in shared menus or traveller lists.
2. **In-App Friend Discovery & Invitation (User A → User B)**: User A creates a trip → opens **People** tab → searches User B's exact `@TripSplitID` → clicks **Invite to trip** → confirms User B appears in **Pending invitations** and duplicate invites are prevented.
3. **Notification Bell Accept & Decline (User B)**: Confirm User B sees the pending count badge on the header bell → opens notifications → clicks **Accept** → verify User B joins the trip atomically, lands in `/trips/{tripId}`, appears in Travellers for both accounts, and the pending invitation disappears. Repeat on a second trip and click **Decline** → verify User B is NOT added to the trip and `memberCount` stays unchanged.
4. **WhatsApp Invite for Unregistered Friend (User A → User C)**: In **People** tab, search a non-existent `@TripSplitID` → verify the friendly not-found prompt and **Share trip invitation on WhatsApp** button open `https://wa.me/?text=...` with the trip name, code, and `/home?join=CODE` link → open that join link in an incognito window as unregistered User C → sign up → verify User C is automatically joined to the trip and redirected to `/trips/{tripId}`.
5. **Real-Time Expenses & Eligibility**: User A adds an equal-split expense → User B sees it live → User B adds an exact-split expense → verify join/leave eligibility windows, Admin-only participant overrides, and **Leave trip** read-only preservation.
6. **Balances, Settlements & Reload Recovery**: Record a settlement → undo it → test stale-tab conflict detection → reload every workspace tab (`?tab=expenses`, `?tab=balances`, `?tab=people`) and verify zero horizontal overflow on 375px mobile viewports.
