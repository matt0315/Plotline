# Plotline

Plan a whole event in one place: floor plan, satellite site map, guests and seating, run sheet, suppliers, budget, forms and crew. Open it and start — no signup.

Built as a faster, simpler competitor to GoodEvent. GoodEvent sells seven separate products (Maps, Layout, Docs, Planner, Time, Business, Network). Plotline puts all of that into **one event document**, so the modules are linked instead of re-typed:

| You do this… | …and this updates by itself |
|---|---|
| Drag a guest onto a chair | Guest list shows their table; seating counts update |
| Book a supplier's quote | Budget actual and forecast update; top-bar over/under changes |
| Set a supplier's arrival time | It appears on the run sheet |
| Set crew call times and rates | Calls go on the run sheet; hours × rate goes into the budget |
| Place tables, bars, marquees | The load list counts them |
| Crew fill a form on a share link | The response lands in Docs on your next open |
| A guest replies on the RSVP page | Their RSVP, meal, allergies and access needs fill in on the guest list |
| The client edits their page | Guests, ticked-off tasks and mood board photos join your plan |
| Move the event date | Every checklist due date moves with it |

## What's in it

- **30-second onboarding.** Pick event type, headcount, date and venue. It generates a correctly spaced floor plan, a timed run sheet, a budget with typical costs in your currency (picked from your locale), a supplier checklist linked to the budget, forms and crew call times.
- **Checklist.** A list for each event type, with due dates counted back from the event and squeezed into the time left. Tasks go to you, the client, a supplier or crew, and can be private.
  - **Email reminders (Pro):** at about 8 am in the organiser's time zone, a week before, the day before and three days late. One digest per person, replies go to the organiser, and each has a stop link.
- **RSVP page (Pro).** One link or QR code for every guest. They find their name and reply for their party, with meals, allergies, access needs and sub-events. Can be opened to people not on the list.
- **Sub-events.** Rehearsal dinners, brunches and so on, each with its own guest list and replies.
- **Client's page (Pro).** The client edits the guest list, adds to the mood board and ticks off tasks, and sees only the sections switched on.
- **Templates.** Save a checklist, run sheet, budget or floor plan and use it in the next event.
- **Mood board.** Up to 24 photos, a palette pulled from any of them, and style notes.
- **Floor plan.** A library of 180 items at real size: tables, seating, AV and lighting, bars and catering, décor, facilities, barriers, games and vehicles. Search it by name or use. Rotate, resize, snap, align, measure, lock, and use layers. Chairs are drawn around tables. It flags walkways under 0.915 m (36 in) and anything blocking a fire exit.
  - **Trestles join up** into long tables: drag one onto another's end, or tap "Add a trestle to the run".
  - **Your kit:** add your own items at their real size, and set what you own and what each item costs to hire. The load list shows what you're short, and a budget line follows the plan's kit cost.
  - **Request an item:** send a name, its size and up to 3 photos. A stand-in goes on your plan straight away. Read requests with `npm run requests`.
- **Marquees and structures.** Frame, clearspan, pole, sailcloth, stretch and tipi tents in standard spans and whole bays, with walls, doorways and every leg and pole. Poles are solid, so a table on one gets flagged. Link a marquee to the site map and it keeps the same size there. The load list counts tents, sidewall metres and weights.
- **Fill an area.** Press F, then drag out an area or click inside a marquee or room. Choose rounds, trestle runs, theatre rows or cocktail tables and a spacing, and see the result before placing it. It keeps walkways, exits, a gap in front of the stage, and poles clear.
- **Tables and chairs.** Round, square, oval, banquet, half-moon, serpentine and sweetheart tables at any size and angle. Chairs space themselves, sit along one side, or move one at a time.
- **Room setups.** Keep several versions of a room (airwalls open or closed, wet weather), each with its own tables and seating. A room drawn from the guest count is marked as unconfirmed until you enter its real size.
- **Capacity guide.** Each room and marquee shows its area, rough capacity by layout, and whether its exits cover the people seated (number of exits, and 5 mm of exit width per person). Shortfalls appear in the inspector and in What's next.
- **3D.**
  - Orbit round the plan or walk through it, in day, golden-hour or night lighting. Marquee roofs and room walls can be solid, see-through or hidden.
  - **View from a seat:** see the stage or screen from any guest's chair.
  - **Sightline check:** flags seats whose view is blocked by a pillar, pole, speaker or wall.
  - Save any view as a PNG.
- **Staging from real decks.** Stages are built from standard 2.44 × 1.22 m (8 × 4 ft) decks: speaker riser, DJ riser, bridal stage, band stage, presentation stage, main stage and catwalk. You can resize by whole decks, turn them, and set the leg height (200–1200 mm). The inspector and load list count the decks, legs, stair sets and skirting, and flag heights that usually need handrails.
- **Venue drawings.** Import DXF, DWG, PDF or a photo and design on top of it. DXF units are read from the file. PDFs can use their printed scale (1:100, etc.). For anything else, draw along one known wall to set the scale.
- **Venue library.** Plans are private by default. A venue can publish its plan so organisers can find it and plan on it.
- **Site map.** Real satellite imagery. Assets are placed at true size. Draw zones to get area and perimeter, and measure distances.
  - **Capacity by area:** say what a zone is for (standing crowd, seated, picnic, queue, camping, parking) and it shows how many people, pitches or cars it holds. What's next warns when crowd areas hold fewer than you expect.
  - **Rows, notes and arrows:** repeat a stall or toilet block in a numbered row, add notes to any item, drop text notes, and draw flow arrows.
  - **Whose spot:** link an item to a supplier and their pack shows where they set up.
- **Guests.** Paste a list, or import an Excel workbook (read in the browser by `src/modules/Guests/xlsx.ts`) or a CSV. Columns are matched automatically and shown for checking first, unknown ones go to notes, and importing again updates people already listed. Track side, group, RSVP, meal choice, dietary needs and allergies, access and seating needs, and plus-ones. Seat guests by dragging, or auto-seat by group.
- **Meal colours.** Colour the chairs by what's being served, with a key and totals, on screen and in the floor plan PDF.
- **Table plan designer.** Print a guest-facing seating plan with a live preview:
  - Layouts: "find your seat" A–Z board, by table, table cards (one or two per page), or a caterer sheet with meals, allergies, access needs and totals.
  - Six font styles built from embedded Google Fonts (Playfair, Cormorant, Great Vibes and more), or pick the heading and name fonts and an accent colour yourself.
  - Paper from A4/Letter up to A1 and 24 × 36″ posters. Names auto-size to fit one sheet.
- **Run sheet.** Split into set-up, event and pack-down. Handles overnight builds. "Shift this and everything after" moves the rest of the day when things slip.
- **Suppliers.** Group by category and compare quotes side by side against the budget. Choosing one books it and declines the others. Mark who the venue requires or recommends, with a warning if you book against its rules, and a ready-made list of questions to send the venue.
- **Budget.** Shows target, forecast, committed, paid and due, with a category breakdown. Each event can be planned in any of 28 currencies. Switching currency can convert every amount (budget, quotes, payments, crew rates) at an approximate rate, or keep the numbers. The subscription is always billed in USD.
- **Docs.** A form builder with 7 safety and ops templates. Forms support photo capture and on-screen signatures. You can get a crew QR link (no login needed), a CSV of responses, and PDFs.
- **Crew roster.** Plan who does what and when, before, during and after the event: site prep and lawn mowing days out, marquee builds, bump in, table and equipment setup, lighting, service, bar, security, pack down, bump out and cleaners.
  - Each shift has a section, task, day, times and location, and is covered by either your own team (with "2 of 4 filled" tracking) or a supplier's team.
  - Suggested rosters come with every event type. Unfilled positions and double-booked people are flagged.
  - Event-day shifts appear on the run sheet, other days get their own section, and suppliers show the shifts they're rostered on.
  - Your team's hours × rates go into the budget, and the roster PDF lists every day.
- **Export event pack.** One PDF with the cover, floor plan (vector), site map, seating chart, place cards, guest list, run sheet, suppliers, crew, budget and load list. The load list also exports as a spreadsheet (CSV).
- **Sharing (Pro).** A live read-only link for the whole plan, and a pack for each supplier, crew team or person with only their part.
  - **Comments:** anyone with a link can comment without an account. Comments land in the organiser's inbox (the speech bubble in the top bar), who can reply and mark them done. Each link only sees its own comments.
  - **Link opens:** each link shows how often and how recently it's been opened (the organiser's own visits aren't counted).
  - **Visitor page:** a public page with the map and what's on, with a QR code and an embed snippet. The Worker strips guests, suppliers, crew, money, forms, notes and cable runs before it's sent.
- **Feedback button.** It's in the top bar on every screen, so anyone (no account needed) can say what they need. Submissions are saved to D1 with which screen they were on and their event type, never their event data. Read them with `npm run feedback`.
- **Also:** ⌘K command palette, undo/redo (drags count as one step), autosave, works on phones.

## Pricing

**One price: $39/month USD.** Everything is included, with no per-seat fees.

- **Free:** one event, stored in the browser, watermarked exports. DXF, PDF and image import all work, because they're parsed in the browser.
- **Pro ($39/mo):** unlimited events, cloud sync, live share links and crew form links, RSVP pages, the client's page, email reminders, clean exports, DWG conversion, and publishing to the venue library.
- **Venues:** free to upload. Premium venue listings are planned as a later revenue line.

Unit economics at $39: Stripe takes about $1.43 and infrastructure a few cents, so each user contributes about **$37.40**. Fixed cost is the **Cloudflare Workers Paid plan at $5/mo**, which includes the database, file storage and 3,000 sign-in emails a month, plus your domain. **Break-even is 1 customer.** Satellite tiles from ArcGIS are free up to 2M a month, then $0.15 per 1,000.

## Stack

React 19 + TypeScript + Vite · Tailwind v4 · Zustand + Immer (undo/redo) · Leaflet with ArcGIS satellite imagery · hand-rolled SVG floor plan editor · `dxf`, `pdfjs-dist` for imports · jsPDF + svg2pdf for export.

Backend, all on **Cloudflare**:

- **Workers** serve the app and the `/api` routes (`worker/`).
- **D1** holds accounts, sessions, event metadata, venue plans and pending crew responses (`migrations/`).
- **R2** holds event documents and venue drawings.
- **Email Service** sends magic-link sign-in emails and checklist reminders. An hourly Cron Trigger (`worker/reminders.ts`) finds events where it's 8 am. Test it locally with `curl localhost:5173/cdn-cgi/handler/scheduled`.
- **Stripe** (Checkout and Customer Portal) handles billing. **CloudConvert** handles DWG conversion.

How it's put together:

- `src/types/event.ts` is the whole data model. Every module reads and writes one `EventDoc`.
- `src/store/persistence.ts` is the **only** code that knows where data lives. It always writes to the browser (IndexedDB), and also writes to the Worker when signed in on Pro.
- The browser never talks to the database. Every `/api` route checks the session cookie and, for paid features, the user's Pro flag, so the paywall can't be bypassed from the client. `src/store/account.ts#gate()` mirrors those checks in the UI.
- `src/lib/derived.ts` holds every cross-module link (budget read-through, run-sheet rows from suppliers and crew, seating stats, load list, "what's next"). These are computed, not copied, so they can't drift.

Security notes:

- Sessions are HttpOnly, SameSite=Lax cookies, and the database stores only hashes of session and sign-in tokens.
- Sign-in links work once, expire after 20 minutes, and are rate-limited per email.
- Mutating requests from another origin are rejected.
- Share tokens are 192-bit random values.
- Crew responses go to a holding table rather than into the event, so an organiser's autosave can never overwrite one.
- **Changes from links** (RSVPs, the client's edits, ticked tasks) go into the `changes` table in order. The organiser's app merges everything after the last one its copy has (`EventDoc.inbox`), and the Worker lays unmerged ones over whatever it sends out. Both use `src/lib/changes.ts`. The Worker rebuilds each change from only the fields that link may touch. Merged rows are pruned after 30 days.
- The RSVP page never sends the guest list. A search needs a full name, returns only names, and is limited to 30 tries a minute per address (`LIMITER`).
- Task titles and event names in reminder emails can't contain working links, so the emails can't be used for phishing.

## Run it locally

Needs **Node 22+** (Wrangler requires it; there's an `.nvmrc`).

```bash
npm install
npm run db:migrate:local   # creates the local D1 database
npm run dev
```

`npm run dev` runs the app and the Worker together, with a local D1 database, local R2 and a simulated email binding. In development (`APP_ENV=development` in `.dev.vars`):

- Sign-in links appear on screen instead of being emailed.
- The account menu has a **Dev: switch to Pro** toggle for testing paid features without Stripe.

## Going live on Cloudflare

1. **Log in and create resources**

   ```bash
   npx wrangler login
   npx wrangler d1 create plotline          # copy the database_id into wrangler.jsonc
   npx wrangler r2 bucket create plotline-files
   npm run db:migrate:remote
   ```

2. **Email.** Onboard your sending domain with `npx wrangler email sending enable yourdomain.com` (this adds the SPF/DKIM records). Then set `EMAIL_FROM` in `wrangler.jsonc`, for example `hello@yourdomain.com`.

3. **Satellite imagery.** Create an API key in the ArcGIS Location Platform developer dashboard, scoped to basemaps. Set `VITE_ARCGIS_KEY` in `.env.local` or your build environment. **Don't launch without a key:** the dev fallback uses Esri's public endpoint, which isn't licensed for commercial use. MapTiler and Mapbox keys also work (see `.env.example`).

4. **Stripe (Payment Link, no secret key needed)**
   - The $39/mo **Payment Link** is set as `STRIPE_PAYMENT_LINK` in `wrangler.jsonc`. "Upgrade" sends signed-in users there, tagged with their account ID (`client_reference_id`) and email.
   - **Link settings → After payment:** redirect to `https://www.plotlineapp.online/?checkout=success`.
   - **Webhook:** Developers → Webhooks → add an endpoint at `https://www.plotlineapp.online/api/stripe-webhook` for `checkout.session.completed` and `customer.subscription.created`, `.updated`, `.deleted`, `.paused` and `.resumed`. Then run `npx wrangler secret put STRIPE_WEBHOOK_SECRET` and paste the signing secret. The Worker verifies Stripe's signature itself.
   - **Manage billing:** Settings → Billing → Customer portal → enable the portal login link, and set it as `STRIPE_PORTAL_LINK` in `wrangler.jsonc`.
   - **Public details:** check the business name customers see at checkout (Settings → Business → Public details).

   The webhook is the only thing that grants Pro. A card failure (`past_due`) or a cancellation switches it off. Prefer the API? Set the `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` secrets and remove `STRIPE_PAYMENT_LINK`; Checkout Sessions take over.

5. **Who's using it.** Run `npm run stats` (or `npm run stats 29` for the last 29 days). It shows signed-up accounts, Pro subscribers, cloud-synced events, and how many people opened the app. App opens matter because free users plan without an account, so they never appear in the database. Those counts come from Cloudflare analytics and include automated site checkers. It also shows **anonymous usage counts** from the app (`POST /api/t`, `worker/usage.ts`, table `usage_daily`):
   - which features were used each day, such as events created (by type), PDFs, table plans, 3D, fill, imports, share links, sign-ins and upgrade clicks;
   - active browsers per day, from a random id hashed with the date.

   No event content, account or IP is stored, and Do Not Track is honoured.
   **Search pages.** The marketing pages (`/event-floor-plan/`, `/wedding-seating-chart/`, `/marquee-layout-planner/`, `/event-run-sheet/`, `/goodevent-alternative/`), `robots.txt` and `sitemap.xml` are generated from `scripts/pages.mjs`. Edit the words there, run `npm run pages`, then deploy. Screenshots live in `public/img/`.
6. **Feedback and item-request alerts.** Both are always saved to D1. Run `npm run feedback` or `npm run requests` to read the latest 50. Each one is also emailed to `FEEDBACK_TO` (set in `wrangler.jsonc` to `hello@plotlineapp.online`, which Cloudflare Email Routing forwards to the owner's inbox). This needs Email Sending set up (step 2). Replying goes straight to the sender when they left an email.

6. **DWG (optional).** Run `npx wrangler secret put CLOUDCONVERT_API_KEY`. The browser uploads directly to CloudConvert, and jobs are tagged with the user's ID. LibreDWG is deliberately not used because it's GPL v3.

7. **Deploy**

   ```bash
   npm run deploy
   ```

8. **Custom domain: live at https://www.plotlineapp.online.** DNS is on Cloudflare; the registration is still with VentraIP.
   - `wrangler.jsonc` serves the app on `www.plotlineapp.online`, with `workers_dev` switched off.
   - `npm run deploy:apex` deploys a tiny Worker that 301-redirects `plotlineapp.online` to `www`, keeping the path. That gives one canonical address, one session cookie and one set of saved events.
   - Email Sending is enabled for the domain; its SPF, DKIM, bounce and DMARC records are in place. Sign-in emails come from `hello@plotlineapp.online`, which needs the Workers Paid plan to email any address.
   - In the dashboard, turn on **SSL/TLS → Edge Certificates → Always Use HTTPS**. Session cookies are HTTPS-only.
   - Optional: move the registration to Cloudflare Registrar once the 60-day new-domain lock ends (about 29 November 2026).

## Deliberately not built (yet)

- Live multi-cursor editing. Cloud sync and share links are in; Cloudflare Durable Objects would add this without a rewrite.
- GoodEvent Time's geofenced clock-in with selfies. Crew rosters and call times are in.
- A two-sided supplier marketplace (GoodEvent Network). Suppliers is your own private directory. A good next step is "find suppliers near this venue" via an Apify Google Maps actor.
- Hire-company tooling: stock control, invoicing your own clients, Xero sync.
- DXF text, dimensions and hatches. Imports carry geometry and line colour only.
