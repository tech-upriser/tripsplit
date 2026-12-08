# TripSplit

**Plan together. Track shared costs. Settle fairly.**

TripSplit is a collaborative group-trip planner that brings multi-stop itinerary planning, member invitations, shared expense tracking, live balances, and end-of-trip settlement into one responsive application.

**Live application:** https://tripsplitttt.vercel.app  
**Source repository:** https://github.com/tech-upriser/tripsplit

---

## Overview

Group trips rarely follow a simple point-to-point route. People may join after the trip has started, leave early, participate in only some activities, or pay for shared costs on behalf of everyone. TripSplit models those real-world cases rather than treating every expense as an automatic equal split across the entire group.

The application uses Firebase Authentication and Cloud Firestore for persistent, multi-user data. Financial calculations are implemented as deterministic TypeScript domain logic; they do not depend on an LLM.

## Core capabilities

| Area | What TripSplit supports |
| --- | --- |
| Trip planning | Create trips with dates, origin, destination, base currency, and a multi-stop route |
| Shared itinerary | Add, edit, remove, and reorder stops; record arrival/departure details, stay duration, notes, and a different travel mode for each leg |
| Home dashboard | Highlight an in-progress journey, show upcoming and recent trips, and provide quick create/join actions |
| Trips overview | Browse all journeys and filter by upcoming, in-progress, and past status |
| Collaboration | Live Firestore updates for trip details, members, itinerary, expenses, and settlements |
| Invitations | Find registered travellers by exact @TripSplitID, send in-app invitations, or share a six-character invite code/link through WhatsApp |
| Join after sign-up | A new traveller can open an invite link, create an account, and continue through automatic invite redemption |
| Notifications and activity | See trip invitations and recent membership, expense, and trip activity |
| Membership lifecycle | Record joined/left status and timestamps; former members retain read-only access to trip history |
| Expense splitting | Record title, amount, category, payer, date/time, participants, equal splits, and exact per-person amounts using integer minor-unit arithmetic |
| Eligibility windows | Exclude expenses before a member joins or at/after they leave; allow Admin-approved fixed-cost overrides for existing members |
| Balances | Show paid amounts, consumed shares, settlements, and each member’s net position |
| Settlement tracking | Generate a deterministic payment plan; record or void payments and refresh outstanding balances |
| Trip report | Show total spend, category breakdown, day-wise trend, paid-versus-share comparison, and suggested transfers |
| Profile and identity | Maintain a traveller profile and unique TripSplit ID for finding registered users |
| Trip lifecycle | Admins can close/reopen trips; members can leave while historical trip records remain available |
| Access control | Firestore rules enforce authentication, membership, roles, privacy boundaries, and atomic writes |

## Product screenshots

A visual tour of the main TripSplit experience, from discovering the product and planning a route to inviting travellers and settling shared expenses.

### Discover and plan

<p align="center">
  <img src="docs/screenshots/01-landing-page.png" alt="TripSplit landing page" width="49%" />
  <img src="docs/screenshots/02-home-dashboard.png" alt="TripSplit home dashboard" width="49%" />
</p>

### Trips and collaboration

<p align="center">
  <img src="docs/screenshots/03-trips-overview.png" alt="Trips overview with journey status filters" width="49%" />
  <img src="docs/screenshots/04-activity-feed.png" alt="Recent trip activity feed" width="49%" />
</p>
<p align="center">
  <img src="docs/screenshots/05-create-trip-basics.png" alt="Three-step trip creation wizard" width="49%" />
  <img src="docs/screenshots/06-join-trip.png" alt="Join a trip using an invite code or link" width="49%" />
</p>
<p align="center">
  <img src="docs/screenshots/07-invite-travellers.png" alt="Invite registered travellers by TripSplit ID" width="49%" />
  <img src="docs/screenshots/08-notifications.png" alt="Notifications and trip invitations" width="49%" />
</p>

### Expenses, balances and reporting

<p align="center">
  <img src="docs/screenshots/09-balances-settlement.png" alt="Live balances and suggested settlement" width="49%" />
  <img src="docs/screenshots/10-trip-report.png" alt="Trip report with category and day-wise spending charts" width="49%" />
</p>

## Additional implemented features

- A personalised home dashboard with an in-progress trip highlight and quick actions.
- A journey gallery with upcoming, in-progress, and past filters.
- An activity feed and notification panel for invitations and recent trip changes.
- Registered-user discovery using unique TripSplit IDs, plus shareable WhatsApp invite links.
- Payment recording and voiding, with balances recalculated from the financial ledger.
- Admin-controlled trip closure and reopening while retaining the historical report.
- Responsive layouts for desktop and mobile screens.

> Screenshots are stored in `docs/screenshots/`. Upload the ten PNG files using the exact filenames above for this gallery to render on GitHub.

---

## How the important workflows work

### Create and plan a trip

1. Sign in or create an account.
2. Create a trip with its name, dates, base currency, origin, destination, and route.
3. Add intermediate stops and choose a travel mode for each leg.
4. Review the trip and create it.
5. Open the trip workspace to collaborate with other travellers.

Active joined members can edit the shared trip details and itinerary while the trip is open. The base currency is fixed after creation so existing expense and settlement records remain consistent. The Admin controls invitation management and trip close/reopen actions.

### Invite and join travellers

- **Registered traveller:** The Admin searches for an exact @TripSplitID and sends an in-app invitation. The recipient can accept or decline from the notification area.
- **New or unregistered traveller:** Share the trip’s six-character code or WhatsApp join link. The recipient signs up or logs in, then the app resumes the pending invite and attempts to join the trip.
- Joining creates a member record with a server timestamp. A user who has already joined cannot join the same trip a second time.

### Late joiners and early leavers

Each membership has a join timestamp and, when applicable, a leave timestamp. Expense eligibility uses the expense’s incurred-at timestamp:

- The join boundary is inclusive: an expense incurred at or after the join time may include that member.
- The leave boundary is exclusive: an expense incurred at or after the leave time does not automatically include that member.
- Pending invitees are not eligible participants.
- The Trip Admin can explicitly include a former member in a fixed expense, such as a prepaid booking, using the Admin override. A person invited only through a public join link must first join the trip before they can be selected for an expense.

Leaving a trip does not delete the member or their historical expenses. The member becomes a former traveller, retains read-only access, and remains part of the historical ledger so earlier payments and shares are still reflected in balances and settlement calculations.

### Expense calculations and settlement

TripSplit stores amounts as integer minor units (for example, paise for INR) to avoid floating-point money errors. Equal splits distribute any remainder one minor unit at a time, and exact splits must add up to the original expense amount.

For each valid expense, the payer receives credit for the amount paid and each selected participant receives their assigned share. A person paying and participating is credited for the payment and debited for their own share; they are not charged to themselves.

The balance engine reconciles payments and shares into a zero-sum net balance. For up to 14 members with non-zero balances, the settlement engine uses exact zero-sum subset partitioning to find a globally minimum number of transfers. For larger groups it uses a deterministic greedy fallback that still clears every balance but does not guarantee the global minimum. Recorded settlements reduce outstanding balances; voiding a settlement restores the previous position. A settlement suggestion is revalidated against the latest ledger before it is recorded. Editing an expense also checks the version originally loaded, preventing a stale form from silently overwriting another traveller's newer edit. Expense entry records both local date and time so membership eligibility is evaluated against the actual incurred-at timestamp.

### Close a trip

The Admin can close a trip from the **Report** tab. Closing locks further trip and expense edits while preserving the historical ledger and report. The Admin can reopen the trip when appropriate.

**Current scope limitations:** Permanent trip deletion and Admin ownership transfer are not implemented. Firestore trip deletion is explicitly denied. An Admin therefore cannot leave their own trip until an ownership-transfer workflow exists; use **Close trip** to finish the trip instead.

---

## Technology stack

| Layer | Technologies |
| --- | --- |
| Application | Next.js 16 App Router, React 19 |
| Language | TypeScript 5.7 |
| Styling | Tailwind CSS v4, shadcn/ui components, Lucide icons |
| Authentication | Firebase Authentication (email/password) |
| Database and live sync | Cloud Firestore |
| Unit and domain tests | Vitest |
| Security-rule tests | Firebase Emulator Suite and @firebase/rules-unit-testing |
| Hosting | Vercel |

## Architecture

The codebase separates UI, Firebase data access, and deterministic trip/finance domain logic.

~~~text
app/
  home/                    Home dashboard and invite-link entry
  trips/                   Trips list, creation wizard, trip workspace
  activity/                Activity feed
  profile/                 Account profile and TripSplit ID
components/
  app-shell/               Responsive navigation and application shell
  auth/                    Sign-up, sign-in, and auth state
  dashboard/               Dashboard and join-trip dialog
  trips/new/               Trip creation steps and review
  trips/workspace/         Overview, Itinerary, Expenses, Balances, Report, People
lib/
  auth/                    Authentication and pending invite intent
  data/                    Firestore repositories and services
  firebase/                Firebase client configuration
  trips/                   Membership, expense, balance, settlement, and report logic
  types/                   Shared TypeScript contracts
  validation/              Input validation
tests/
  *.test.ts                Unit and property-based tests
  rules/                   Firestore security-rule emulator tests
firestore.rules             Firestore authorization rules
firestore.indexes.json      Firestore index configuration
firebase.json               Firebase and emulator configuration
.env.example                Required client environment variables
~~~

## Data model and privacy

| Collection | Purpose |
| --- | --- |
| users | Private account profile, readable only by its owner |
| publicProfiles | Minimal public identity index for exact TripSplit ID lookup; no email address |
| handleClaims | Reserves unique handles and prevents duplicate TripSplit IDs |
| trips | Trip details, route summary, status, currency, and membership counters |
| trips/{tripId}/members | Per-trip role, membership status, join/leave timestamps, and display identity |
| trips/{tripId}/stops | Ordered route stops and stop-level itinerary data |
| trips/{tripId}/expenses | Expense records and participant split amounts |
| trips/{tripId}/settlements | Recorded or voided member-to-member payments |
| tripInvitations | Private in-app invitations |
| inviteCodes | Active six-character codes used by share links |

Firestore rules deny collection enumeration for the public identity indexes, keep private user documents owner-only, restrict trip reads/writes to trip participants, and validate sensitive membership and financial changes. Do not add service-account credentials or private secrets to the repository.

## Getting started

### Prerequisites

- Node.js 20.19 or newer (CI uses Node.js 22)
- pnpm 12.26.0 (the version declared in package.json)
- Java 21 for running Firestore Emulator tests
- Firebase CLI for deploying Firebase rules/indexes and running emulators

### 1. Install dependencies

~~~bash
corepack enable
pnpm install --frozen-lockfile
~~~

### 2. Configure Firebase

Copy the example file:

~~~bash
cp .env.example .env.local
~~~

Add the Firebase **Web App** configuration values from Firebase Console → Project settings → Your apps → Web app.

| Variable | Required | Description |
| --- | --- | --- |
| NEXT_PUBLIC_FIREBASE_API_KEY | Yes | Firebase Web API key |
| NEXT_PUBLIC_FIREBASE_APP_ID | Yes | Firebase Web App ID |
| NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN | Yes | Firebase Authentication domain |
| NEXT_PUBLIC_FIREBASE_PROJECT_ID | Yes | Firebase project ID |
| NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID | No | Firebase messaging sender ID |
| NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET | No | Firebase Storage bucket |

Enable **Authentication → Email/Password** and create a **Cloud Firestore** database in the Firebase project.

### 3. Deploy Firestore rules and indexes

For a configured Firebase project:

~~~bash
firebase deploy --only firestore:rules,firestore:indexes --project <firebase-project-id>
~~~

The production Vercel domain must also be listed under Firebase Authentication → Settings → Authorized domains.

### 4. Run locally

~~~bash
pnpm dev
~~~

Open http://localhost:3000.

## Verification and tests

Run the same categories of checks used by the GitHub Actions workflow:

~~~bash
# Unit, domain, and property-based tests
pnpm test

# TypeScript
pnpm exec tsc --noEmit

# Firestore rules against the local emulator
pnpm test:rules

# Production build
pnpm build
~~~

The Firestore rules suite runs against the emulator; it does not deploy or modify production rules.

The test suites cover expense parsing/splitting, membership eligibility, balances and reconciliation, settlement minimisation and payment history, trip reporting, invitation helpers, and Firestore authorization rules.

## Deployment

The repository is connected to Vercel. Pushes to the main branch trigger the production deployment and GitHub Actions checks.

Before enabling a submission/evaluation environment:

1. Configure all required NEXT_PUBLIC_FIREBASE_* variables in Vercel for the Production environment.
2. Confirm Firebase Email/Password authentication is enabled.
3. Deploy the current Firestore rules and indexes to the intended Firebase project.
4. Add the production Vercel domain to Firebase Authentication authorized domains.
5. Open the live site in a private browser session and verify sign-up, sign-in, trip creation, invitations, joining, expenses, balances, and report generation.
6. Keep the public deployment available for the evaluation period.

## Evaluator walkthrough

A short, repeatable demonstration can use two or more separate browser profiles:

1. User A signs up and creates a trip with at least four stops and different travel modes between legs.
2. User A shares the trip link with User B. User B opens the link, creates an account or signs in, and completes the join flow.
3. Both users open the same trip and confirm that itinerary changes are reflected in the other session.
4. User A records a Day 1 expense shared by the original travellers.
5. User B joins on Day 3. Record a new expense and confirm User B is included in the Day 3 expense but not automatically included in the Day 1 expense.
6. User B leaves the trip. Record another expense after the leave timestamp and confirm User B is not automatically included.
7. As Admin, demonstrate an explicit fixed-cost override for a prepaid item when appropriate.
8. Open **Balances** and **Report**. Show total trip spend, each member’s paid-versus-share position, the category and daily charts, and the simplified settlement plan.
9. Record a suggested payment, verify balances update, then demonstrate voiding the payment if time permits.
10. Close the trip as Admin and show that the final report is retained and further expense editing is locked.

## Repository and submission checklist

- [ ] Public deployment URL opens without authentication or runtime errors.
- [ ] Evaluators can create a test account and complete the main flow.
- [ ] Firestore rules and indexes are deployed to the production Firebase project.
- [ ] GitHub Actions is green on the latest main commit.
- [ ] Vercel production deployment is Ready.
- [ ] .env.example is present and contains names only, no secrets.
- [ ] README setup, features, late-joiner rules, settlement approach, and extra features are documented.
- [ ] Add current application screenshots under docs/screenshots/ and embed them in this README before final hand-in.
- [ ] Optional: record a two-minute demonstration covering multi-stop planning, a late joiner, expenses, and settlement.

---

Built for collaborative trips where the route changes, the group changes, and the numbers still need to add up.
