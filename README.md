# computerization

a desktop task manager that reads and updates tasks from a google sheet and can send completion emails. built with electron + next.js.

## what it does

- shows tasks from a google spreadsheet in a simple table (pending / completed tabs)
- lets you mark tasks as done and send an email to the requester before updating the sheet
- lets you reopen completed tasks and notify the user by email
- monthly stats tab: requests per month and per location, with a simple bar chart
- print support for the current view (tasks or stats)
- frameless window with custom title bar (minimize, maximize, close)

the app ui is in hebrew (rtl). column names and status values can be tuned via env vars.

## how to run

### prerequisites

- node.js (v18 or newer)
- a google cloud project with the sheets api enabled and a service account (json key)
- for email: gmail with an app password (or another smtp setup if you change the code)

### setup

1. clone the repo and install deps:

   ```bash
   npm install
   ```

2. add a `keys` folder in the project root and put your google service account json there as `keys/service-account.json`. the service account must have access to the spreadsheet you use.

3. create a `.env` file in the project root (see below). do not commit `.env` or `keys/`.

### how to set up `.env` (step by step)

1. copy the example:

   ```bash
   copy .env.example .env
   ```

2. open `.env` and fill in your values.

3. sanity check:
   - `NEXT_PUBLIC_SPREADSHEET_ID` should look like a long id from the google sheets url.
   - `NEXT_PUBLIC_SHEET_NAME` must match the tab name exactly (case-sensitive).
   - `EMAIL_PASS` is a gmail app password (not your regular password).

4. restart `npm run dev` after changing `.env` so the app picks up the new values.

### env vars

put these in `.env` (no quotes needed for values):

| variable | description |
|----------|-------------|
| `NEXT_PUBLIC_SPREADSHEET_ID` | id of the google spreadsheet (from the url) |
| `NEXT_PUBLIC_SHEET_NAME` | name of the sheet/tab to use (e.g. `Sheet1`) |
| `NEXT_PUBLIC_DEPARTMENT_NAME` | optional; shown in the header (default: "מחשוב") |
| `STATUS_PENDING` | optional; label for pending status (default: "בטיפול") |
| `STATUS_COMPLETED` | optional; label for completed status (default: "בוצע") |
| `DATE_COL` | optional; column header for date (default: "חותמת זמן") |
| `LOCATION_COL` | optional; column for location (default: "מיקום התקלה") |
| `EMAIL_COL` | optional; column for recipient email (default: "כתובת אימייל") |
| `CONTENT_COL` | optional; column for request content (default: "תיאור התקלה") |
| `MESSAGE_COL` | optional; column where the sent message is stored (default: "מייל שנשלח") |
| `EMAIL_USER` | gmail address used to send mail |
| `EMAIL_PASS` | gmail app password (not your normal password; create at myaccount.google.com/apppasswords) |
| `EMAIL_SUBJECT` | optional; subject of notification emails (default: "עדכון משימה") |
| `EMAIL_FROM_NAME` | optional; "from" name (default: "מערכת מחשוב") |

for gmail you need 2fa and an app password. if you get auth errors, try opening [accounts.google.com/DisplayUnlockCaptcha](https://accounts.google.com/DisplayUnlockCaptcha) and clicking continue, then restart the app.

### dev

run next and electron together (next on port 3000, electron loads it):

```bash
npm run dev
```

### production build

### build tutorial (pack a windows installer)

this repo uses `electron-builder` and outputs to `dist/`.

1. install deps:

   ```bash
   npm install
   ```

2. make sure these exist (they are bundled into the app during packaging):
   - `.env`
   - `keys/service-account.json`

3. build next.js:

   ```bash
   npm run build
   ```

4. package the electron app:

   ```bash
   npm run electron-build
   ```

5. find your installer under `dist/` (nsis `.exe`).

notes:
- if you change `.env` or `keys/service-account.json`, you must rebuild to get the new values into the packaged app.
- if your build fails, delete `dist/` and try again (it’s a build artifact).

### quick production build

build next, then pack the electron app:

```bash
npm run build
npm run electron-build
```

output goes to `dist/`. the build includes `.next/`, `keys/service-account.json`, and `.env` from the project dir, so keep those in place when building.

## project layout

- `main.js` – electron main process (starts next, creates window)
- `preload.js` – exposes window controls to the renderer
- `pages/` – next.js pages and api routes
- `pages/api/sheet.js` – read/update/delete spreadsheet rows
- `pages/api/sendMail.js` – send notification emails
- `components/` – e.g. custom title bar
- `lib/googleSheets.js` – google sheets api client using the service account
- `styles/globals.css` – global and print styles

## license

ISC. see [LICENSE](LICENSE).
