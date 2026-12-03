# Job Tracker

A local-first Kanban board for job applications, with follow-up tracking, reports and Google Drive resume storage.

New here? Open the clickable [design walkthrough (PDF)](docs/design/Job_Tracker_Walkthrough.pdf) or browse the [screens](docs/design/).
Job data stays in your browser (IndexedDB). Google Drive is optional and stores resumes plus a backup.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5180. The port is fixed because Google sign-in only works from an authorized address
(5180 is used because another local app already runs on 5173).

## Google Drive setup

1. In Google Cloud Console, create an OAuth client of type **Web application**.
2. Add `http://localhost:5180` to **Authorized JavaScript origins**.
3. Put the Client ID in `.env.local` (copy `.env.example`):
   ```
   VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   ```
4. Restart `npm run dev`.

The app asks only for the `drive.file` scope, so it can see only the files it creates, in `My Drive / Job_Tracker_Resumes`.
Never put the Client Secret in this project. The sign-in token is kept in memory and is gone after a page refresh or after about an hour; click **Connect** again when asked.

## Deploy to Vercel

1. Import the project and set **Root Directory** to `Chapter_3.5_Job_Fit/Job_Tracker`.
2. Add `VITE_GOOGLE_CLIENT_ID` under Project → Settings → Environment Variables.
3. Add the Vercel URL to the OAuth client's Authorized JavaScript origins.

`vercel.json` sends every path to `index.html`, so refreshing `/report` works.

## Good to know

- Data belongs to one browser and one address. `localhost:5180` and your Vercel URL keep separate data; move it with **Export** / **Import** or **Restore from Drive**.
- Clearing site data deletes local jobs. Keep Drive backup on, or export now and then.
- Moving a card by keyboard: use **Edit** and change **Status**.
