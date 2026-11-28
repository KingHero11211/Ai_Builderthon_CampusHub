# Bennett Campus Hub

## Student sign-in

Register a single-tenant Web application in Bennett University’s Microsoft Entra tenant with delegated Microsoft Graph `User.Read`. Register the production callback `https://bennett-campus-sync.vercel.app/api/student-auth/callback`. For local testing, register `http://localhost:5173/api/student-auth/callback` too.

Set `STUDENT_ENTRA_TENANT_ID`, `STUDENT_ENTRA_CLIENT_ID`, and `STUDENT_ENTRA_CLIENT_SECRET` on the server. Generate a separate random `STUDENT_SESSION_KEY` of at least 32 characters and set `SYNC_ORIGIN` to the deployed origin without a trailing slash. Use Vercel Production environment variables for the hosted app, then redeploy.

Students use the same Microsoft button for their first and later visits. Campus Hub accepts only Bennett tenant members whose primary Microsoft Graph email ends in `@bennett.edu.in`. If staff use the same domain and access must be student-only, require user assignment to the enterprise application and assign Bennett’s student group or approved student users. Student sessions do not grant Campus Sync admin access.


## Campus Sync

Campus Sync imports event announcements into a private review queue. An administrator can edit a draft, verify its date and registration link, and publish it to the existing discovery feed, calendar and organizer pages.

### Paste an announcement

Open `/campus-sync/` as an administrator. Paste the public announcement text and select **Extract event drafts**. Review and publish each listing separately. Gemini is the primary extractor. If it fails and Groq is configured, Campus Sync retries with Groq. Set `GEMINI_API_KEY` and optionally `GROQ_API_KEY` in the server environment. `GEMINI_MODEL` and `GROQ_MODEL` override the default models.

### Deploy announcement intake on Vercel

Use the Vite build preset and Node.js 22 or newer. Run `deploy/campus-sync.sql` in the Supabase SQL editor. Set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_ROLE_KEY` to its server-side secret or legacy service role key. Set a random `SYNC_ADMIN_KEY` of at least 32 characters, the AI keys, and `SYNC_ORIGIN` to the canonical HTTPS site origin without a trailing slash. Redeploy and use that origin to access the admin page. Enter secrets directly in the Vercel Production environment settings.

Vercel supports paste, extraction, review and publishing. Use the long-running Node deployment below for direct Outlook mailbox sync.

### Run the downloaded build

1. Extract the entire ZIP. Install Node.js 22.13 or newer. The included production build and server use only Node built-ins at runtime.
2. Copy `.env.example` to `.env` in the project root. Set `SYNC_ORIGIN=http://localhost:5173` for local use.
3. In the university Microsoft Entra tenant, register a single-tenant **Web** application. Add the redirect URI `http://localhost:5173/api/sync/callback`. Configure delegated Microsoft Graph **Mail.Read**. The app also requests **offline_access** for background synchronization. Request university administrator consent if your tenant restricts user consent. Set `ENTRA_TENANT_ID` (directory GUID), `ENTRA_CLIENT_ID`, and `ENTRA_CLIENT_SECRET` (secret value) in the server environment.
4. Run `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` twice. Set `SYNC_ADMIN_KEY` to the first value and `SYNC_TOKEN_KEY` to the second. Give the admin key only to authorized reviewers. Retain the encryption key across restarts. To withdraw admin access, rotate the admin key and restart the service.
5. Set `SYNC_SENDERS` to a comma-separated list of exact university or club announcement email addresses approved for processing. Configure the Gemini and optional Groq keys described above.
6. Run `npm start`, open `http://localhost:5173/campus-sync/`, and sign in with the Campus Hub admin key. Select the initial import window (1–365 days, default 30), choose **Connect University Outlook**, and complete the university sign-in on Microsoft's site.
7. Expand each draft and verify its details against the announcement. **Approve and publish** makes it discoverable. Mark registration **Confirmed open** only after checking signup availability. Students can find other approved events with the existing date and registration filters.

### Hosting and operation

Run one long-lived Node process behind HTTPS and use persistent storage for `SYNC_DB` (default `.campus-sync/campus.sqlite`). Set `SYNC_ORIGIN` and the Entra redirect URI to the public origin. Set `HOST` and `PORT` if your host requires different listener settings. Back up the private database and preserve the encryption key separately. Static hosting alone supports the curated site. Campus Sync needs the Node service on the same origin.

The service polls every 15 minutes by default (`SYNC_INTERVAL_MINUTES`) and supports manual sync. Each run processes up to 20 pages and checkpoints progress for the next run. It imports new Inbox announcements and deduplicates normalized titles by date. Announcements without a valid event date or recruitment deadline are skipped. Existing published events require editorial handling for subsequent changes.

The service checks sender addresses and subjects before fetching candidate bodies. It excludes attachments, removes quoted history and common contact details, screens for sensitive terms, and sends up to 6,000 characters of matching text to the configured AI provider. These filters are heuristic. Use a mailbox and senders appropriate for processing university announcements. Disconnecting clears stored mailbox credentials, processed message IDs and the sync cursor. Microsoft consent can be revoked separately in the university account.

To rebuild from source, run `npm install` and `npm run build`. Run `npm run test:sync` for simulated provider tests or `npm test` for both catalog and sync tests.

## Demonstrating the prototype

Open `/demo/` for six fictional listings set at 6:45 PM IST on 27 November 2026. Search for Verve, choose Recruitment and First-year students, open the audition details, and follow Register to the example organizer page. Confirm eligibility to finish the demonstration. The simulated signup collects no personal data. Switch to Past for an expired recruitment, or All Upcoming for a workshop whose signup has closed. The sample catalog lives in `src/data/demo-opportunities.json`.

Campus opportunity discovery for Bennett University, Greater Noida. Students can search for workshops, screenings, competitions, festivals and recruitments, then follow the organizer’s public signup link.

## Develop and verify

Use Node.js 22.13 or later.

```sh
npm install
npm run dev
npm test
npm run build
npm run preview
```

Deploy `dist/` to a static host that serves directory index files. The build writes index files for all calendar, archive, organizer and event routes so direct links and refreshes work on a static host.

## Edit the campus catalog

Edit `src/data/opportunities.json` for listings, `src/data/organizers.json` for clubs and chapters, and `src/data/series.json` for recurring events. These are plain JSON files. Run the tests and production build after editing.

1. Confirm details against a public organizer page. Add a unique URL-safe `id`, title, description, category, type and `organizerIds`. Use the existing category and type names in `src/catalog.ts`.
2. Add each co-host ID to the same listing. For a recurring event, share its `seriesId` and create a new listing with its own ID, date and signup URL.
3. Use `date` and optional `endDate` for known calendar dates. Write known start, end and deadline times as timestamps like `2026-12-04T18:00:00+05:30`. If only the deadline date is published, enter it as `YYYY-MM-DD`. The site displays the date without a time and closes the listing at the next Kolkata midnight unless marked closed sooner. For recruitments, `deadline` controls whether the application appears this week. Omit unverified eligibility, venue, time and deadline fields.
4. Add `sourceUrl` and `lastChecked` (YYYY-MM-DD) when you check a source. Set `signupUrl` to the organizer’s actual signup page. Use `registration: "open"` only when the organizer confirms open registration, `"walk-in"` when confirmed, `"check"` if the signup page exists but its current status is uncertain, and `"closed"` for a confirmed closure. Omit signup fields when the organizer has shared none.
5. Correct fields in place and keep the ID stable. For cancellations set `cancelled: true` and leave the original date and source available. Listings lose the Register action at the exact cutoff, and move to the archive after the known event end or the final campus calendar date. For a confirmed past event with no full date, set `historical: true` and omit the partial date from the date field.
6. For a proposed or example listing, set `demo: true`. Demo records are excluded from all public views. Test fixture data stays in the test file.

### Campus details to confirm

- AI Buildathon Workshops 3 and 4 have organizer signup pages and a campus-level location. Exact registration deadlines, eligibility, rooms and start/end times remain unverified.
- Sunset Cinema has no confirmed upcoming screening date or signup link in the supplied catalog. The past SRK screening uses the date from the project brief. Its public source is still needed.
- The ACM event page provides the day and month for the NAO workshop. The year needs confirmation. The complete Project Studio calendar date also needs confirmation.
- Confirm current recruitment windows and organizer-specific public links where the directory uses the university’s general club page.

### Image credits

- The club marquee, directory cards and club pages use official artwork from [Bennett University’s Clubs and Societies directory](https://www.bennett.edu.in/bennett-life/life-at-campus/club-and-societies/). The JPEGs live in `public/media/clubs/` and are matched by organizer ID in `src/data/club-images.ts`.
- The campus hero photo is [BU DRONE IMAGE -3](https://commons.wikimedia.org/wiki/File:BU_DRONE_IMAGE_-3.jpg) by Rohitsoniverma, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This project uses the 1280 px Commons thumbnail and crops it in the page layout.
- The Uphoria and Verve images come from [Bennett University’s Uphoria 2024 recap](https://www.bennett.edu.in/media-center/blog/bennett-university-cultural-fest-uphoria-2024-unfolded-its-vibrant-canvas/) and [Times of India’s Uphoria 4.0 coverage](https://timesofindia.indiatimes.com/city/noida/dance-music-and-masti-at-bennett-universitys-uphoria/articleshow/74414863.cms).
- Workshop cover art comes from the organizer’s Luma pages for [Workshop 3](https://luma.com/y19ri3da) and [Workshop 4](https://luma.com/f2b696om).



## UI component setup

This Vite project uses TypeScript and Tailwind CSS v4. Shared UI components live in
`src/components/ui` and global styles live in `src/styles.css`. The `@/` alias
points to `src/` in both Vite and TypeScript. The shadcn CLI uses `components.json`
to place generated primitives in the same UI folder, so imports such as
`@/components/ui/hero-3` resolve consistently.

Dependencies are declared in `package.json`. Run `npm install` and `npm run dev`
to work on this project. To recreate this setup in a new React Vite project, start
with `npm create vite@latest my-app -- --template react-ts`, install Tailwind
with `npm install -D tailwindcss @tailwindcss/vite`, add the Tailwind Vite plugin
and the `@/` alias, then run `npx shadcn@latest init`. Point the CLI at the global
stylesheet and `@/components/ui`. Install the hero motion library with
`npm install framer-motion`.
