# My Budget

A small home-screen web app for a personal budget kept in Google Sheets.
The sheet stays the only database: the app reads it and adds, changes or deletes
rows in the Transactions tab through a small Apps Script web app bound to the sheet.

- Opens instantly: the app is cached on the phone and shows the last data it saw,
  then refreshes in the background.
- Balances, income and "Left to spend" stay hidden until you tap the eye.
- Log with the + button: type or say "45 coffee cash", check the form, tap Save.
- Mark paid on planned payments.
- No budget data, sheet link or key is stored in this repository.
  The web app URL and access key are typed once into the app and stay on the phone.

## Setup

### 1. Add the script to your sheet copy
1. Open your budget sheet copy, then **Extensions > Apps Script**.
2. Replace the contents of `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs).
3. Open **Project settings** (gear), tick **Show "appsscript.json"**, and replace that file
   with [`apps-script/appsscript.json`](apps-script/appsscript.json).
4. Back in the editor, pick `setup` in the function list and press **Run**.
   Allow access when Google asks. Open **Execution log** and copy the access key.
5. **Deploy > New deployment**, type **Web app**, Execute as **Me**,
   Who has access **Anyone**, then **Deploy**. Copy the web app URL (it ends in `/exec`).

The script runs only when the app calls it. It sets no triggers and runs nothing on a schedule.
"Anyone" means anyone with the URL can reach it, and every call is refused without the access key.
To change the key, run `setup` again and paste the new key into the app.

### 2. Put the app online (GitHub Pages)
1. In this repository, **Settings > Pages**, Source **Deploy from a branch**,
   branch **main**, folder **/ (root)**, then **Save**.
2. After a minute the app is at `https://<your-user>.github.io/MyBudget/`.

### 3. Install it on your phone
1. Open the link in Chrome on Android.
2. Menu (⋮) > **Add to Home screen** > **Install**.
3. Open it from the home screen, paste the web app URL and the access key, tap **Connect**.

### Updating the script later
After editing `Code.gs`, use **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**,
so the URL stays the same.

## What the script writes
- **Transactions**, columns A:J only (ID, Date, Type, Amount, Category, Account, To account, Note,
  Recurring item, Subcategory).
- **Daily budgets**, columns A:B only: today's budget (from Calc!R26) as today's row, and, once,
  any earlier day of the cycle that has no row, from its "If missed" figure.
  Earlier days' figures are never changed.

It never writes formula cells.

## Files
- `index.html`, `app.css`, `base.css`, `ui.js`, `data.js`: the dashboard.
- `shim.js`: loads and caches the sheet data, sends changes.
- `log.js`: the log form, quick text and voice parsing, setup screen.
- `sw.js`, `manifest.webmanifest`, `icons/`: offline cache and home-screen install.
- `vendor/d3.min.js`: D3 v7.9.0 (ISC licence, see `vendor/d3-LICENSE`).
- `apps-script/`: the sheet script.
- `docs/gemini.md`: optional instructions for logging through Gemini in Google Sheets.
