# My Budget

AI helpers (Gemini, Antigravity, Claude): read [AGENTS.md](AGENTS.md) before changing anything.

A small home-screen web app for a personal budget kept in Google Sheets.
The sheet stays the only database: the app reads it and adds, changes or deletes
rows in the Transactions tab through a small Apps Script web app bound to the sheet.

- Opens instantly: the app is cached on the phone and shows the last data it saw,
  then refreshes in the background.
- Balances, income and "Left to spend" stay hidden until you tap the eye.
- Log with the + button: type or say "45 coffee cash", check the form, tap Save.
- Optional Gemini: say or type a sentence in any wording ("hier 120 dh chez Marjane en espèces"),
  Gemini fills the form, you check it and tap Save.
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
1. In this repository, **Settings > General**, at the bottom **Change visibility > Make public**
   (free Pages needs a public repository; it holds no budget data or keys).
2. **Settings > Pages**, Source **Deploy from a branch**,
   branch **main**, folder **/ (root)**, then **Save**.
2. After a minute the app is at `https://<your-user>.github.io/MyBudget/`.

### 3. Install it on your phone
1. Open the link in Chrome on Android.
2. Menu (⋮) > **Add to Home screen** > **Install**.
3. Open it from the home screen, paste the web app URL and the access key, tap **Connect**.

   Easier: in Project Settings > Script properties add `APP_URL` = your web app URL, then in the sheet choose Extensions > Macros > Connect phone. Open the app on your phone, tap **Scan the code** and point it at the QR code. (Scanning with the phone's own camera also works if it opens the link in the same browser the app was installed from.)

### 4. Optional: log with Gemini
1. Open Google AI Studio (aistudio.google.com), sign in, open **Get API key**, and **Create API key**.
   The free tier needs no card. Google says it may use free-tier requests to improve its products.
2. In the sheet, **Extensions > Macros > Add Gemini key**, paste the key, **OK**.
   (Or in the Apps Script editor, **Project Settings > Script properties**: name `GEMINI_KEY`, value the key.)
3. Reopen the app. Tap **+** and say it, for example "50 dirhams groceries cash".
   The script asks Gemini to read the sentence and saves the row straight away. If the amount,
   the category or (for an expense) cash versus current account isn't clear, the app asks first.
   You can also say "remove the last one" or "the 20 dirham groceries was actually 25":
   the app shows the transaction it found and changes nothing until you tap to confirm.
   **Use the form instead** opens the old form; its green star fills the form with Gemini.

What goes to Gemini: the sentence, today's date and your category names. When the sentence sounds
like a change or removal (remove, delete, wrong, actually, supprime, en fait…), your 30 latest
transactions go too, so Gemini can find the one you mean.
When you ask a question ("how much on groceries this month?", "can I afford a 300 dh dinner?"),
the script also sends this cycle's totals, today's budget, account balances, planned payments,
the savings goal and your transactions since the start of last cycle, so Gemini can answer.
After each log, change or removal the app adds a short tip (card fee, pay-back, per-day impact)
worked out on your phone from the sheet; nothing extra goes to Gemini for tips.
To use another model, add a script property `GEMINI_MODEL`
(default `gemini-flash-lite-latest`). This key is separate from a Google AI Pro subscription.

### Updating the script later
When `Code.gs` changed on GitHub: in the sheet, **Extensions > Macros > Get newest script from GitHub**,
press **Copy script**, open the editor, paste it over `Code.gs` and save, then
**Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**, so the URL stays the same.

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
- `docs/gemini.md`: instructions for logging through Gemini inside Google Sheets on a computer.
