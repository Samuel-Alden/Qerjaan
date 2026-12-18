# Product Requirements Document (PRD)

## Local-first, on-demand gig marketplace

- **Document status:** Draft v0.1 — ready for product and technical review
- **Prepared:** 18 December 2026
- **Initial market:** Indonesia
- **Launch geography:** One pilot city/area to be selected
- **Product format:** Responsive web application (mobile-friendly)
- **Working product name:** Undecided

> This PRD records the decisions made so far and turns them into an implementable first release. It is not legal advice or a final technical specification. Items marked **Open decision** must be confirmed before implementation or public launch.

---

## 1. Product summary

The product is a local-first marketplace that connects people and businesses who need one-time tasks completed with people and businesses who can provide the required service.

Unlike a conventional career network or long-term job board, the product is designed around short-duration, task-based work. A client describes a task, the platform finds suitable workers, and the client can either compare candidates manually or ask the platform to invite the best match. Workers can also publish service listings so clients can discover specific offers.

The marketplace supports both physical and digital work. Physical work uses location and travel-radius matching. Digital work can be offered remotely and should not be restricted by physical distance by default.

### 1.1 Product vision

Make it straightforward for people and businesses to find trustworthy help for one-time tasks, and make it easier for people and businesses to turn their skills into paid opportunities.

### 1.2 Problem statement

People who need a small task completed often rely on personal contacts, social media posts, or broad job platforms. These methods can be slow, hard to filter, and provide limited structure for comparing suitability, availability, location, and price.

People who can perform one-time work may also struggle to make their skills discoverable beyond their immediate network.

### 1.3 Proposed solution

A two-sided marketplace with:

1. Reusable worker profiles containing skills, experience, availability, service area, and portfolio material.
2. Optional service listings with descriptions, pricing, delivery mode, and examples.
3. Gig requests created by clients with task details, budget, schedule, and location or remote status.
4. Manual discovery that ranks relevant workers and services.
5. An automatic matching flow that invites the best eligible candidate and, after a decline or expiry, can try the next candidate.
6. In-app messaging, gig status tracking, and post-completion reviews.

### 1.4 Product principles

- **One account, multiple capabilities:** A person or business can both hire and offer services.
- **Consent before commitment:** A match is a recommendation, not an assignment. A worker must accept an invitation, and both sides must confirm the agreed terms.
- **Explainable matching:** Show the practical reasons a candidate is relevant instead of presenting an opaque score alone.
- **Privacy by default:** Do not expose a worker's home address or exact live location in public discovery.
- **Safety before breadth:** “Any kind of gig” means any permitted, reasonably safe service—not unlawful, exploitative, or inherently dangerous work.
- **Simple MVP:** Use deterministic rules before introducing AI or complex marketplace automation.
- **External payment:** The platform does not collect, hold, escrow, or transfer users' money in the MVP.

---

## 2. Goals and non-goals

### 2.1 MVP goals

- Let eligible individual and business accounts create a profile.
- Let an account enable both client and worker capabilities.
- Let workers add skills and publish multiple service listings.
- Let clients create physical or digital gig requests.
- Find and rank suitable workers using skills, availability, budget fit, and location rules.
- Support manual selection and automatic invitation.
- Let workers accept, decline, or allow invitations to expire.
- Let both parties communicate and track the agreed gig lifecycle.
- Collect reviews after a gig is marked complete.
- Give moderators basic tools to review reports and remove unsafe listings or accounts.

### 2.2 Non-goals for MVP

- Processing payments, escrow, deposits, or automated payouts.
- Guaranteeing that a worker will complete a task or that a client will pay.
- A full payroll, employment, tax, or contractor-management system.
- Long-term job recruitment, résumé screening, or a social networking feed.
- Native iOS or Android applications; the first release is a responsive web app.
- AI-based candidate selection, generative job writing, or semantic embeddings.
- Complex business team management, multi-branch companies, or enterprise permissions.
- A public bidding/auction system with competing offers. This can be evaluated after the core invite-based flow is validated.
- Nationwide operational rollout on day one. The initial pilot should focus on one chosen city or service area.

---

## 3. Target users and roles

### 3.1 Account types

**Individual account** — represents a person.

**Business account** — represents a business or organization. The MVP may support one owner/administrator per business profile. Multi-member team access is deferred.

### 3.2 Capabilities

Every eligible account can use either or both capabilities:

- **Client capability:** create gig requests, discover workers/services, invite workers, manage accepted gigs, and review workers.
- **Worker capability:** publish skills and services, set availability and service areas, receive invitations, complete gigs, and review clients.

These are not mutually exclusive account types. A photographer can offer photography and also hire an editor. A business can hire a delivery helper and offer its own design services.

### 3.3 MVP audience and age policy

The intended audience is broad: individuals, freelancers, professionals, and businesses. However, because the product facilitates paid work, private messaging, and potentially in-person meetings, the recommended MVP policy is **18+ only**. Do not implement child accounts or allow minors to arrange gigs in the initial release. Reconsider this only after specialist Indonesian legal review, a child-safety risk assessment, and any required age assurance, parental-consent, and product-design controls are understood and implemented.

A simple date-of-birth checkbox should not be assumed to satisfy legal age-assurance requirements. The product owner must obtain advice on the requirements that apply to the actual product and its features.

### 3.4 Main personas

| Persona | Need | Key actions |
|---|---|---|
| Individual client | Get a small task done without searching many channels | Create request, browse candidates, invite, chat, confirm completion |
| Business client | Find temporary help or a one-time service | Create request, filter by skills/location/budget, recruit, review |
| Individual worker | Make skills and services discoverable | Build profile, add skills, publish listings, set availability, accept gigs |
| Business provider | Offer services to local customers | Create business profile, publish service listings, respond to invitations |
| Moderator | Protect users and marketplace quality | Review reports, hide content, suspend accounts, record actions |

---

## 4. Core product concepts

The implementation must distinguish the following records:

- **Profile:** the individual or business identity displayed on the platform.
- **Worker profile/capability:** the skills, experience, availability, service area, and portfolio associated with a profile.
- **Skill:** a normalized capability tag selected from or mapped to the platform taxonomy.
- **Service listing:** a reusable offer describing something the worker provides, including price format and delivery mode.
- **Gig request:** a one-time task that a client wants completed.
- **Invitation:** a request sent by a client to a worker to take a specific gig.
- **Engagement (accepted gig):** the agreed work record created after the worker accepts and both parties confirm the terms.
- **Conversation/message:** the communication associated with an invitation or engagement.
- **Review:** feedback submitted after an engagement is completed.
- **Report:** a user-submitted safety, fraud, or policy complaint.

Do not collapse a gig request, invitation, and accepted engagement into one database row with an ambiguous status. They have different lifecycles and permissions.

---

## 5. Primary user journeys

### 5.1 Onboarding

1. User registers and verifies an email address or phone number.
2. User selects individual or business profile type.
3. User confirms they meet the launch age requirement.
4. User completes the required profile fields.
5. User can enable client capability, worker capability, or both.
6. A worker-capable profile adds skills, service area/remote preference, availability, and optional portfolio material.
7. A business profile may be marked as unverified or verified; the verification status must be visible and must not imply more checks than were actually completed.

### 5.2 Worker setup

A worker can:

- Add a display name or business name, short description, profile image/logo, and service location.
- Select multiple skills from a controlled taxonomy and optionally add searchable keywords.
- Add experience and portfolio examples.
- Set availability (available, unavailable, or availability schedule; MVP may begin with a simple availability toggle plus date/time windows).
- Set whether they accept physical work, remote work, or both.
- For physical work, set a service-area center and a maximum travel radius.
- Publish multiple service listings.

A service listing should contain:

- Title and description.
- Category and related skills.
- Delivery mode: physical, remote, or either.
- Pricing format: fixed price, starting price, hourly, or quote required.
- Price in IDR where a price is specified.
- Estimated delivery duration or lead time.
- Optional portfolio images/files.
- Active/paused status.

### 5.3 Client creates a gig request

Required fields:

- Title.
- Description and expected deliverables.
- Category and required skills.
- Delivery mode: physical or remote.
- Budget format: fixed, range, or negotiable/quote.
- Budget amount/range where provided, in IDR.
- Desired date/time or deadline.
- For a physical gig: selected location and search radius.
- Optional attachments and additional requirements.
- Matching mode: manual selection or automatic matching.

Validation should prevent publishing a request without the information needed to match it safely and meaningfully. Exact physical location should not be displayed publicly in search results.

### 5.4 Manual discovery

1. Client submits a gig request.
2. The system filters workers who are active and eligible for the requested delivery mode.
3. For physical work, the system applies the requested search radius and worker travel area.
4. Results are ranked and show a concise explanation such as “matching skills,” “within your selected area,” and “available for the requested period.”
5. Client opens a profile or service listing to review details.
6. Client sends an invitation with the gig details and proposed terms.
7. Worker accepts or declines. The client is notified of the result.

### 5.5 Automatic matching

1. Client submits a gig request and chooses “Find someone for me.”
2. The matching engine applies hard eligibility filters and calculates a ranking for the remaining candidates.
3. The system sends an invitation to the highest-ranked eligible candidate.
4. The worker can accept, decline, or not respond before the invitation expires.
5. If declined or expired, the system may invite the next eligible candidate.
6. The client can stop the process at any time and see the current status.
7. The worker is never hired without accepting. The client and worker must confirm final terms before the engagement is marked confirmed.

**Important:** Automatic matching means automatic candidate selection and invitation—not forced assignment or guaranteed acceptance. Invitation expiry duration and maximum retries are **Open decisions** for the pilot and must be configurable rather than hard-coded.

### 5.6 Engagement and completion

After an invitation is accepted:

1. Both sides review and confirm the final terms: scope, deliverables, price, due date, delivery mode, and any agreed payment arrangement.
2. The engagement becomes confirmed.
3. Either party can mark that work has started; the product records the status transition.
4. Worker submits completion; client confirms completion or raises a report.
5. Both parties can leave a review once the engagement is completed.
6. Payment is arranged externally by the parties. The app may record each party's self-reported payment confirmation but must clearly state that it did not process or guarantee the payment.

### 5.7 Service listing discovery

Clients can browse service listings by category, skill, delivery mode, location (when physical), and price format. A client may contact/invite the provider using a specific listing as context. Service listings are reusable advertisements; accepting a listing is not itself an engagement until a separate agreement is confirmed.

---

## 6. Functional requirements

Priority definitions: **P0** = required for MVP; **P1** = important follow-up; **P2** = later enhancement.

### 6.1 Identity and profiles

| ID | Requirement | Priority |
|---|---|---|
| ID-01 | Register, sign in, sign out, and recover account access | P0 |
| ID-02 | Verify email or phone before sending invitations or publishing services | P0 |
| ID-03 | Create individual or business profile | P0 |
| ID-04 | Support client and worker capabilities on the same profile | P0 |
| ID-05 | Edit profile description, avatar/logo, and public contact-safe details | P0 |
| ID-06 | Show verification status accurately and consistently | P0 |
| ID-07 | Business multi-member roles and ownership transfer | P2 |

### 6.2 Skills and services

| ID | Requirement | Priority |
|---|---|---|
| SK-01 | Select multiple skills from a managed taxonomy | P0 |
| SK-02 | Search skill taxonomy and map common synonyms to canonical skills | P0 |
| SK-03 | Create, edit, pause, and archive service listings | P0 |
| SK-04 | Support physical, remote, and either delivery modes | P0 |
| SK-05 | Support fixed, starting, hourly, and quote-required price formats | P0 |
| SK-06 | Add optional portfolio material with file validation | P1 |
| SK-07 | Display availability | P0 |
| SK-08 | Advanced weekly recurring availability calendar | P1 |

### 6.3 Gig requests and recruitment

| ID | Requirement | Priority |
|---|---|---|
| GIG-01 | Create, edit, publish, cancel, and expire gig requests | P0 |
| GIG-02 | Specify required skills, scope, budget, schedule, and delivery mode | P0 |
| GIG-03 | Search and filter worker profiles and service listings | P0 |
| GIG-04 | Send direct invitations to selected workers | P0 |
| GIG-05 | Worker can accept or decline an invitation | P0 |
| GIG-06 | Automatic matching invites the top eligible candidate | P0 |
| GIG-07 | Retry with the next candidate after decline/expiry, subject to configured limits | P0 |
| GIG-08 | Prevent duplicate active invitations for the same worker and request | P0 |
| GIG-09 | Worker can browse an open gig board and apply without an invitation | P1 |
| GIG-10 | Save gig drafts and duplicate a previous request | P1 |

### 6.4 Matching and location

| ID | Requirement | Priority |
|---|---|---|
| MAT-01 | Apply hard eligibility filters before ranking | P0 |
| MAT-02 | Rank candidates using skill relevance, availability, location, budget fit, and reliability signals | P0 |
| MAT-03 | Explain major match reasons in the UI | P0 |
| MAT-04 | Support physical distance choices of 5, 10, 25, and 50 km, plus a custom value where appropriate | P0 |
| MAT-05 | Remote gigs are not filtered by physical distance by default | P0 |
| MAT-06 | Worker can specify a travel/service radius for physical work | P0 |
| MAT-07 | Let users choose a location manually; GPS permission is optional | P0 |
| MAT-08 | Store and query geographic points with a spatial index | P0 |
| MAT-09 | Do not publish exact worker home coordinates or exact client job address in public search | P0 |
| MAT-10 | Support city/province filters in addition to radius search | P1 |

### 6.5 Messaging and notifications

| ID | Requirement | Priority |
|---|---|---|
| MSG-01 | Create a conversation tied to an invitation or engagement | P0 |
| MSG-02 | Restrict messaging to relevant participants; no public direct messages | P0 |
| MSG-03 | Support text messages and basic attachment handling with validation | P1 |
| MSG-04 | Notify users of invitations, acceptance, decline, expiry, and status changes | P0 |
| MSG-05 | Provide in-app notification history | P0 |
| MSG-06 | Email/push notification preferences | P1 |

### 6.6 Engagement, reviews, and external payment record

| ID | Requirement | Priority |
|---|---|---|
| ENG-01 | Create an engagement after invitation acceptance and bilateral terms confirmation | P0 |
| ENG-02 | Record scope, deliverables, agreed price, currency, due date, and delivery mode | P0 |
| ENG-03 | Track confirmed, in-progress, completion-submitted, completed, cancelled, and under-review states | P0 |
| ENG-04 | Allow both parties to self-report external payment status | P1 |
| ENG-05 | Make clear the platform does not process, hold, or guarantee payment | P0 |
| ENG-06 | Allow one review per party per completed engagement | P0 |
| ENG-07 | Provide a report/dispute pathway for a disagreement or safety issue | P0 |
| ENG-08 | Provide a structured cancellation reason | P1 |

### 6.7 Moderation and administration

| ID | Requirement | Priority |
|---|---|---|
| MOD-01 | Report a profile, listing, request, message, or engagement | P0 |
| MOD-02 | Block another account and prevent new invitations/messages between blocked parties | P0 |
| MOD-03 | Admin queue for reports with status and moderator notes | P0 |
| MOD-04 | Moderator can hide a listing/request and suspend an account | P0 |
| MOD-05 | Record moderator actions in an audit log | P0 |
| MOD-06 | Provide policy pages and prohibited-service rules | P0 |
| MOD-07 | Automated fraud scoring and advanced trust-and-safety tooling | P2 |

---

## 7. Matching engine specification

### 7.1 Eligibility filters (hard filters)

A candidate should be excluded before scoring if any required condition fails. At minimum:

- Account and worker capability are active and not suspended.
- Worker profile contains the required skill or a mapped equivalent.
- Worker accepts the requested delivery mode.
- Worker has not blocked the client, and the client has not blocked the worker.
- Worker is not already committed in a way that conflicts with the requested schedule, where availability data is sufficiently reliable.
- For physical gigs, worker service area/travel radius and the client's requested radius are compatible.
- Any explicitly strict budget ceiling is respected.
- The gig request and service category are allowed by marketplace policy.

### 7.2 Ranking signals

For the MVP, use a deterministic and explainable weighted score. A possible initial model is:

| Signal | Initial weight (provisional) |
|---|---:|
| Skill relevance | 40% |
| Availability fit | 20% |
| Distance/travel fit (physical gigs only) | 15% |
| Budget fit | 15% |
| Reliability signals | 10% |

These weights are hypotheses to validate in the pilot, not objective truths. New workers must not be buried simply because they have no reviews. Use a neutral/new-account treatment for missing history and expose match reasons instead of only a numeric score. Avoid using protected or sensitive personal characteristics as ranking features.

### 7.3 Explainability

Each result should display a few grounded reasons, such as:

- “Matches 3 of your 4 requested skills.”
- “Available during your requested time.”
- “Within your 10 km search radius.”
- “Service price is within your stated budget.”

Do not show false precision or imply that the highest score guarantees quality.

### 7.4 Automatic invitation policy

- A client must explicitly start automatic matching.
- Invite one candidate at a time in the MVP to avoid sending a flood of invitations.
- The invitation has a configurable expiry time.
- On decline/expiry, continue to the next eligible candidate until the retry limit is reached or the client stops the process.
- Notify the client when a candidate accepts, declines, or times out.
- The worker always retains the right to accept or decline.
- Before the engagement is confirmed, both sides confirm the final terms.

### 7.5 Evaluation

Track search-to-invitation rate, invitation acceptance rate, time to first acceptance, completion rate, cancellation rate, and report rate. Review match weights using observed outcomes and user feedback; do not optimize only for speed if safety or completion quality worsens.

---

## 8. Location and privacy requirements

- Physical gigs must use a selected task location and a selectable search radius.
- Suggested radii: 5 km, 10 km, 25 km, and 50 km; custom radius is an optional extension.
- Remote gigs must not require GPS permission.
- A user can enter a location manually if they decline browser/device location access.
- Worker discovery uses a service-area point or approximate center, not a public home address.
- The public profile should display a city/area or approximate distance band, not exact coordinates.
- A client’s exact task address should be hidden from public search and shared only with an invited worker when needed for the gig.
- Do not track users continuously in the background.
- Explain why location is requested and provide a way to change or remove it.
- Store a canonical location point and use a geospatial database query. A recommended implementation is PostgreSQL with PostGIS and a spatial index. Supabase's current PostGIS guide recommends enabling the extension in a dedicated `extensions` schema rather than `public`.

---

## 9. Safety, trust, and marketplace policy

### 9.1 Launch policy

- 18+ access policy for the MVP, subject to specialist review of Indonesian child-online-protection requirements.
- Email/phone verification before marketplace participation.
- Clearly distinguish contact verification from identity verification. Do not display “identity verified” unless a real identity check has occurred.
- No public display of private phone numbers, personal email addresses, home addresses, or precise live location by default.
- Users can block and report other users and content.
- In-person gigs should include a reminder to arrange meetings in appropriate public/professional locations where practical and to share plans with a trusted person.

### 9.2 Prohibited or restricted listings

The platform must prohibit unlawful, exploitative, deceptive, or inherently dangerous services. Services that require a professional licence or regulated authorization should remain unavailable until the platform has a documented verification and compliance process. The exact policy taxonomy requires product-owner and legal review before launch.

### 9.3 Trust signals

MVP trust signals may include:

- Email/phone verification status.
- Profile completeness.
- Completed gig count.
- Reviews from completed engagements.
- Response and cancellation history, shown carefully and only after enough data exists.
- Business verification status where actually checked.

Do not present ratings as proof of safety or identity.

### 9.4 Moderation operations

An admin must be able to review a report, inspect the relevant content and basic audit history, apply a proportionate action, document the reason, and reverse an action when appropriate. A public-facing policy and an appeal/contact route should exist before public beta.

---

## 10. Payment model (MVP)

- Client and worker arrange payment directly outside the platform.
- Supported examples may include cash, bank transfer, or QRIS arranged between the parties; the application does not initiate or process these transactions.
- The parties must agree on price, due date, deliverables, and payment timing before confirming the engagement.
- The app may record a self-reported state such as `not_recorded`, `client_reports_paid`, `worker_confirms_received`, or `payment_disagreement` in a later P1 iteration.
- Do not label an engagement “paid” based solely on one party's statement.
- The application must clearly state that it does not hold funds, guarantee payment, or act as an escrow service.
- Payment-related reports can be captured for moderation/support, but the MVP should not claim to adjudicate or recover external payments.

---

## 11. Information architecture / main screens

1. Landing page and category/service discovery.
2. Sign-up, sign-in, and account recovery.
3. Individual/business profile onboarding.
4. User dashboard with client and worker sections.
5. Worker profile editor.
6. Skills manager.
7. Service listing create/edit page.
8. Gig request create/edit wizard.
9. Worker search results and filters.
10. Worker profile and service listing detail pages.
11. Invitation inbox and invitation detail.
12. Automatic matching status view.
13. Conversations/messages.
14. Engagement detail and status timeline.
15. Reviews and public reputation summary.
16. Notifications.
17. Report/block flow.
18. Admin moderation dashboard.
19. Terms, privacy notice, safety guidelines, and prohibited-gig policy.

---

## 12. Data model (conceptual)

This is a starting model, not final SQL. Define foreign keys, indexes, row-level security, and deletion/retention behavior during architecture design.

| Entity | Important fields / relationships |
|---|---|
| `auth.users` | Authentication identity from the auth provider |
| `profiles` | `id`, `account_type` (individual/business), display name, public bio, avatar/logo, status, verification flags |
| `profile_capabilities` | `profile_id`, can_hire, can_offer_services |
| `business_details` | `profile_id`, business display/legal details, verification state (optional) |
| `skills` | Canonical skill taxonomy, category, synonyms/aliases |
| `profile_skills` | Profile-to-skill join, proficiency/experience metadata if used |
| `worker_settings` | Profile ID, availability, remote/physical preferences, service-area point, travel radius |
| `service_listings` | Owner profile, title, description, delivery mode, price type/amount, status |
| `service_listing_skills` | Listing-to-skill join |
| `gig_requests` | Client profile, scope, delivery mode, budget, schedule, status, private task location |
| `gig_request_skills` | Gig-to-required-skill join |
| `match_runs` | Gig request, mode, started/stopped state, scoring version, retry count |
| `match_candidates` | Match run, worker profile, rank, score components, eligibility reasons |
| `invitations` | Gig request, client profile, worker profile, status, expiry, invitation terms |
| `engagements` | Accepted gig, bilateral confirmed terms, status, completion timestamps |
| `conversations` | Engagement/invitation context and participant references |
| `messages` | Conversation, sender, content, timestamps, attachment references |
| `reviews` | Engagement, reviewer, reviewee, rating, text, moderation state |
| `reports` | Reporter, target type/ID, category, description, status |
| `blocks` | Blocking profile, blocked profile, timestamp |
| `notifications` | Recipient, type, data reference, read timestamp |
| `moderation_actions` | Moderator, target, action, reason, timestamp, audit metadata |

### 12.1 Data integrity rules

- Use database constraints for valid state transitions where feasible.
- Keep invitations separate from engagements.
- Prevent duplicate reviews for the same reviewer/engagement pair.
- Do not accept arbitrary user IDs from the browser as proof of authorization.
- Enforce row-level security for every table exposed through the client data API.
- Store all timestamps in UTC and render in the user's local timezone.
- Record money as integer minor units or a suitable exact numeric type; never use floating-point arithmetic for currency.
- Record a scoring-model version with each match run so matching outcomes can be audited.

---

## 13. Proposed technical direction

The product owner has not formally approved a stack yet. The following is a pragmatic recommendation for a solo developer building a responsive web MVP:

| Layer | Proposed choice | Reason |
|---|---|---|
| Web framework | Next.js with App Router | One TypeScript codebase for UI and server-side routes/actions |
| Language | TypeScript | Shared types and safer refactoring |
| UI | Tailwind CSS + shadcn/ui | Fast, consistent responsive interface |
| Backend platform | Supabase | Managed PostgreSQL, Auth, Storage, and Realtime in one service |
| Database | PostgreSQL | Relational model for users, gigs, invitations, reviews, and audit records |
| Geospatial | PostGIS | Radius/distance queries with spatial indexes |
| Validation | Zod | Shared request/form validation |
| Testing | Vitest + React Testing Library + Playwright | Unit, component, and end-to-end coverage |
| Package manager | pnpm | Reproducible workspace/package management |
| Hosting | Choose after the first vertical slice | Avoid committing to a provider before checking current limits, region, cost, and deployment needs |

### 13.1 Architecture constraints

- Start as a modular monolith, not microservices.
- Keep matching logic in a server-side module/service with unit tests.
- Keep location/geospatial queries in the database or controlled server-side database functions.
- Never expose a Supabase service-role key in client code.
- Use row-level security (RLS) as a second layer of protection, not as a replacement for server-side authorization.
- Store database changes as version-controlled migrations.
- Store portfolio uploads in controlled buckets with content-type/size validation and appropriate access rules.
- Use a provider boundary for geocoding/maps so the app is not coupled to one vendor before the vendor is chosen.
- Do not add an LLM to the matching path in the MVP.

---

## 14. Non-functional requirements

### Security

- Enforce authorization on the server and at the database row level.
- Validate all untrusted input on the server.
- Rate-limit authentication, invitation creation, messaging, and reporting endpoints.
- Protect against IDOR by checking the authenticated user's relationship to every requested record.
- Keep secrets out of source control and client bundles.
- Apply file upload size/type limits and safe download policies.
- Log sensitive admin actions without logging passwords, tokens, or unnecessary personal data.

### Privacy

- Collect only data required to operate the marketplace.
- Provide a clear privacy notice, retention policy, and user-data request process.
- Provide account deactivation and deletion workflows with documented exceptions for records that must be retained.
- Do not request continuous location tracking.
- Do not use sensitive personal characteristics as matching features.
- Have an Indonesian privacy/legal specialist review processing purposes, lawful basis, user notices, processor contracts, international transfers, and data-subject rights before public launch.

### Performance and reliability

- Search results should feel responsive on typical mobile connections; set a measurable p95 target after choosing hosting and test data size.
- Paginate or cursor-load long result sets.
- Index common filters and geospatial columns.
- Add error reporting and basic service monitoring before beta.
- Back up the database and test restoration before storing real user data.

### Accessibility and usability

- Responsive layouts for small phones, tablets, and desktop.
- Keyboard-operable forms and dialogs.
- Visible focus states, readable contrast, labels, and useful error messages.
- Avoid relying on color alone for status.
- Primary UI language should be Bahasa Indonesia for the Indonesian pilot; English support can follow.
- Use IDR formatting and store timestamps in UTC while displaying local time appropriately for each user.

---

## 15. MVP acceptance criteria

The MVP is not complete until all of the following can be demonstrated in a staging environment using test accounts:

1. An eligible individual can register, create a profile, and enable both client and worker capabilities.
2. An eligible business can create a business profile and use client and/or worker capabilities.
3. A worker can add several skills, set service preferences/availability, and publish at least one service listing.
4. A client can create a physical gig with a location, radius, required skills, budget, and date/time.
5. A client can create a remote gig that is not geographically restricted by default.
6. Manual discovery returns eligible workers and does not expose private exact coordinates.
7. Physical discovery respects the selected radius and worker service-area constraints.
8. The client can send an invitation; the worker can accept or decline it.
9. Automatic matching selects an eligible candidate, sends one invitation, and handles decline/expiry before trying the next candidate within configured limits.
10. No automatic flow can create a confirmed engagement without worker acceptance and bilateral agreement confirmation.
11. Only authorized participants can read the related conversation and engagement.
12. Both parties can update the allowed engagement states and submit completion/review actions according to the state machine.
13. Users can block/report; admins can review reports and take logged moderation actions.
14. RLS and server-side authorization tests cover cross-account access attempts.
15. CI passes lint, type checking, unit tests, integration tests, and core Playwright journeys.
16. Privacy notice, terms, prohibited-gig policy, and safety guidance are visible before public beta.

---

## 16. Suggested delivery phases

### Phase 0 — Product and technical validation

- Confirm pilot city, legal entity/owner, launch age policy, and brand/name.
- Review this PRD with the father/product owner.
- Produce architecture, data model, state diagrams, threat model, and decision log.
- Verify current hosting/database costs and operating limits.
- Get legal advice on Indonesian privacy, PSE registration, child-safety requirements, and marketplace rules.

### Phase 1 — Foundation

- Repository, CI, responsive shell, design tokens.
- Authentication and individual/business profiles.
- Client/worker capability toggles.
- Database migrations and RLS tests.

### Phase 2 — Worker marketplace

- Skills taxonomy.
- Worker profiles and availability.
- Service listings and portfolio upload.
- Search/browse service listings.

### Phase 3 — Gig requests and manual discovery

- Gig request creation and management.
- Skill and delivery-mode filters.
- Radius search for physical gigs.
- Ranked worker results and direct invitations.

### Phase 4 — Automatic matching and engagement

- Match eligibility and scoring module.
- Automatic invitation, expiry, retries, and stop controls.
- Bilateral terms confirmation and engagement state machine.

### Phase 5 — Communication and trust

- Conversations, notifications, block/report.
- Completion flow and reviews.
- Admin moderation dashboard and audit log.

### Phase 6 — Private beta and hardening

- Security/RLS review, privacy review, load testing, backup/restore test.
- Pilot with a limited invited group in one launch area.
- Measure match success, completion, cancellations, and safety reports.
- Adjust workflow and matching weights before expanding geography.

---

## 17. Success metrics

### Activation

- Percentage of registrations that complete a usable profile.
- Percentage of worker-capable accounts with at least one skill and one active service listing.
- Percentage of clients who publish a complete gig request.

### Marketplace liquidity

- Percentage of valid requests that produce at least one eligible candidate.
- Time from request publication to first accepted invitation.
- Invitation acceptance rate.
- Percentage of gigs completed after acceptance.
- Repeat usage by clients and workers.

### Quality and safety guardrails

- Cancellation and no-show rate.
- Reports per 100 engagements.
- Block rate and response time to serious reports.
- Disagreement rate on completion/payment status.
- Share of searches with no eligible candidate.

Do not optimize for more invitations or faster matching if it increases unwanted contact, failed work, or safety reports.

---

## 18. Open decisions before public beta

1. Product name, visual identity, and domain.
2. Exact pilot city or launch service area.
3. Minimum age/age-assurance policy after legal review; recommended MVP baseline is 18+.
4. Email, phone, or both as required verification.
5. Business verification method and what a “verified business” badge actually means.
6. Initial skill taxonomy and prohibited/restricted service categories.
7. Invitation expiry time and maximum automatic-match retries.
8. Cancellation rules and when a gig can be reopened.
9. Whether payment-status reporting belongs in MVP or P1.
10. Mapping/geocoding provider and associated terms/costs.
11. Moderation staffing and response targets.
12. Legal owner/operator structure, PSE registration, privacy notice, and terms.

---

## 19. Compliance and launch-readiness notes (Indonesia)

This product is likely to fall within one or more categories described by Komdigi's private electronic-system registration guidance because it offers/operates services, supports online communications, and processes personal data. Confirm the exact registration and business requirements with qualified Indonesian counsel and the relevant authorities before public launch. Komdigi's official PSE guidance says registration applies when a private electronic system meets at least one listed criterion: <https://pse.komdigi.go.id/panduan/kriteria-pendaftaran-pse-lingkup-privat>.

The product will process personal data such as profile details, contact verification, messages, location, reviews, and possibly business details. The Indonesian Personal Data Protection Law (UU 27/2022) covers principles, data-subject rights, processing, controller/processor obligations, transfers, and sanctions. Build privacy-by-design and obtain legal review: <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022>.

Indonesia's Government Regulation PP 17/2025 and Permenkomdigi 9/2026 address electronic-system governance for child protection, including minimum-age information, age verification, risk assessment, and child-account protections. The recommended adult-only MVP is a product-risk reduction, not a claim that an age gate alone resolves all obligations. Confirm applicability and implementation with counsel: <https://peraturan.bpk.go.id/Details/316698/pp-no-17-tahun-2025> and <https://peraturan.bpk.go.id/Details/346040/permenkomdigi-no-9-tahun-2026>.

**This section is a launch checklist, not legal advice.**

---

## 20. Definition of done for each feature

A feature is done only when:

- It meets the written acceptance criteria.
- Authorization is enforced server-side and, where relevant, by RLS.
- Empty, loading, success, and error states exist.
- Unit/integration/e2e tests are added at the appropriate level.
- Lint, typecheck, and relevant test suites pass.
- Database changes are versioned as migrations.
- No secrets or real personal data are committed.
- The relevant docs are updated.
- The human owner reviews the diff and approves the merge.
