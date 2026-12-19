# Maintenance guide for AI helpers (Google AI Studio, Gemini, Antigravity, Claude and others)

Read this whole file before changing anything. The owner is not a developer: explain
each change in plain words, change as little as possible, and say exactly which steps
he has to do by hand (usually: Extensions > Macros > Get newest script from GitHub, paste, save a new deployment version).

## What this is

A personal budget app. Four parts:

```
Phone app (this repo, served by GitHub Pages)
   |  HTTPS POST/GET with an access key
   v
Apps Script web app (apps-script/Code.gs, bound to the owner's Google Sheet copy)
   |  reads/writes cells                 |  UrlFetch, only for sentences and questions
   v                                     v
Google Sheet copy (the only database)    Gemini API (model gemini-flash-lite-latest)
```

- The app has no server of its own and no build step. GitHub Pages serves the files in
  the root of branch `main` as they are.
- The sheet is the only place where data lives. The app keeps a cached copy of the last
  data it read, in the phone's local storage, and the app address and key in local storage.
- A separate Gemini chat skill ("mybudget-logger") writes to the same sheet directly from
  the Gemini app. It does not use this code.
- Since 17/12/2026 the sheet copy is the only sheet in daily use: the app, the Gemini skill and
  Claude all log there. The file's name in Google Drive doesn't matter (the script is bound to the file).
- The owner also keeps his ORIGINAL budget sheet and a Claude dashboard as a frozen backup. They are
  not part of this repo and must never be touched or linked from here.

## Never do these

- Never put the access key (Script property `TOKEN`), the Gemini API key (`GEMINI_KEY`),
  the sheet's link or ID, or any budget figure into this repository. The repo is public.
- Never write to formula cells in the sheet. The script may write only:
  - `Transactions` columns A:J (ID, Date, Type, Amount, Category, Account, To account,
    Note, Recurring item, Subcategory);
  - `Daily budgets` columns A:B (date, budget for the day).
  Formula areas that must stay untouched: all of `Dashboard`, all of `Calc`,
  `Accounts` column C, `Recurring` columns H:I, `Settings` B5:B10, `Daily budgets` C:E.
- Never rename the sheet's tabs or move its columns: the script finds data by tab name
  and fixed ranges (see `READS` at the top of `apps-script/Code.gs`).
- Never add triggers or anything that runs on a schedule. The script runs only when the
  app calls it, or when the owner runs a macro.
- Never change the web app deployment's address: always save a new VERSION of the
  existing deployment (steps below), never "New deployment". A new address disconnects the phone.
- Never send more to Gemini than the code already sends (see the header of `Code.gs`).

## Files

| File | What it does |
|---|---|
| `index.html` | The page and its layout |
| `base.css`, `app.css` | Styles. No purple. Balances stay hidden until the eye icon is tapped |
| `ui.js`, `data.js` | Draw the dashboard (cards, calendar, charts with D3) from the sheet data |
| `shim.js` | Talks to the script: loads all data (GET), sends add/update/delete (POST), caches |
| `log.js` | The + button: voice and text logging (the app records 16 kHz WAV and the script's `hear` action has Gemini write it down in English; the phone's speech typing is only the fallback), voice edit/remove, questions, tips, the form, setup/QR scan |
| `sw.js` | Service worker: keeps the app files on the phone so it opens offline |
| `manifest.webmanifest`, `icons/` | Home-screen install |
| `vendor/` | d3 7.9.0 and jsQR (with their licences) |
| `apps-script/Code.gs` | The sheet script (web app + macros) |
| `apps-script/appsscript.json` | Script settings: time zone Africa/Casablanca, web app access, the two macros |
| `docs/gemini.md` | Older notes on logging through Gemini in Sheets |
| `package.json` | Only for Google AI Studio's live preview (a tiny static file server, no packages). GitHub Pages ignores it. Never add dependencies or a build step |

## How the app talks to the script

- `GET <web app URL>?token=<key>` returns everything the dashboard needs (`readAll_`).
- `POST` with a plain-text JSON body `{token, action, requestId, ...}`:
  - `add` `{tx}` (optionally `also: [...]` for a linked row such as a card top-up fee),
    `update` `{id, tx}`, `delete` `{id}`: writes, inside a lock (`writeLocked_`),
    then `saveDailyBudget_()` fills today's `Daily budgets` row;
  - `parse` `{text}`: Gemini reads the sentence and returns a filled form; writes nothing;
  - `log` `{text}`: like `parse`, then writes at once when amount, category and (for expenses)
    the account are known; for edit/delete it only returns the matching rows and the app
    asks the owner to confirm;
  - `ask` `{text, history}`: answers a question about the money; writes nothing;
  - `chat` `{text, history:[{role:'user'|'model', text}]}`: chat mode (Settings switch in the app,
    stored as `mb.chatMode`; off by default). Gemini function calling with the tools in `CHAT_TOOLS`:
    reads (`get_overview`, `find_transactions`, `totals_by`) and `add_transactions`, which saves at once
    (asks cash or card first; refuses a repeat of a row marked `(Saved #id)` in the history).
    `propose_change` / `propose_delete` never write: the app shows a button and the owner taps it.
    Every number comes from the script's tools, never from Gemini's own sums.
- Every call without the right `token` gets `{ok:false, error:'bad_key'}`.
- `requestId` makes a repeated add harmless (deduplication).

## Where the secrets live (values are never in the repo)

| Secret | Where it is | How to change it |
|---|---|---|
| App access key `TOKEN` | Apps Script > Project Settings > Script properties, and on the phone | Run `setup` in the editor, then in the sheet Extensions > Macros > Connect phone, and scan the QR code with the app |
| Web app address `APP_URL` | Script properties (used by the Connect phone macro) | Only if the deployment ever changes |
| Gemini API key `GEMINI_KEY` | Script properties only | Make a key in Google AI Studio (aistudio.google.com > Get API key), then in the sheet Extensions > Macros > Add Gemini key |
| Gemini model `GEMINI_MODEL` (optional) | Script properties | Default is `gemini-flash-lite-latest` |

## Changing the phone app

1. Edit the files on branch `main` (GitHub's website: open the file, pencil icon, "Commit changes").
2. Whenever any app file changes, raise `VERSION` in `sw.js` (for example `mb-v8` to `mb-v9`),
   and add any new file to the `SHELL` list there. Without this, phones keep the old version.
3. GitHub Pages publishes in about a minute. On the phone, close the app and open it again
   (twice if needed) to get the new version.

## Changing the app with Google AI Studio (the owner's usual way)

The owner's Google AI Studio has an app called **MyBudget** (aistudio.google.com > Build > My apps),
imported from this repo on 17/12/2026 and linked to it. Its Settings > Chat > Custom instructions
repeat the key rules of this file.

1. Open the MyBudget app in AI Studio. If anyone changed the code elsewhere (Claude, GitHub's website),
   first open Settings (gear, top right) > GitHub and pull those changes in, so AI Studio works on the
   latest code. If it shows a conflict, keep the GitHub version unless you know better.
2. Ask for the change in plain words in the chat on the left. AI Studio edits the files and shows a preview.
   The preview is never connected to the sheet, so it shows empty cards. That is expected.
3. Check that `VERSION` in `sw.js` went up by one.
4. Settings > GitHub > look at the list of changed files > **Push changes to GitHub**. This commits
   to `main`, and the app on the phone updates about a minute later (close and reopen it).
5. If the change broke something: in GitHub, open the repo > Commits, and ask an AI helper to revert
   that commit (or use AI Studio's Versions tab to go back, then push again).

AI Studio cannot change the live sheet script. If a change needs `apps-script/Code.gs`, edit the copy
here, push it, and tell the owner to update the live script as below (or ask a helper to do it for him).
The Apps Script editor also has its own Gemini side panel.

## Changing the sheet script

The owner's way, after the change is on GitHub (`main`):

1. In the sheet copy: Extensions > Macros > **Get newest script from GitHub**. It shows the newest
   `apps-script/Code.gs` with a **Copy script** button and a button that opens the script editor.
   It changes nothing by itself.
2. In the editor: click `Code.gs`, Ctrl+A, Ctrl+V, Ctrl+S.
3. Deploy > Manage deployments > pencil (Edit) > Version: **New version** > Deploy.
   Never "New deployment": that gives the app a new address and disconnects the phone.
4. To undo: the same Manage deployments box > pencil > pick the previous version > Deploy.

Notes:
- The macro copies `Code.gs` only. If a change also needs `apps-script/appsscript.json` (rare: a new
  macro menu item or a new Google service), that file must be pasted too (Project Settings >
  "Show appsscript.json manifest file in editor"). Never change its `webapp` block.
- If Google shows a permission screen after a change, the code needs a new kind of access. Only the
  owner can allow it. Avoid changes that need new access unless he asked for them.
- A one-click "update itself from GitHub" button is not possible: it needs the Apps Script API, which
  Google won't enable on a sheet script's built-in Cloud project. Don't try again.
- Keep `apps-script/Code.gs` in this repo the same as the live code.

## Testing without leaving traces

- Script: add a temporary function in the editor that calls read-only code
  (for example `Logger.log(JSON.stringify(understand_({text: '45 coffee cash'})))` or `readAll_()`),
  run it, read the Execution log, then delete the function and save. `understand_` and `geminiParse_` write nothing.
- App: log a 1 MAD expense with the note `TEST`, check it appears in `Transactions`,
  then tap Undo (or remove it), and check the last ID in `Transactions` is back to what it was.
- `testChat()` and `testQuestions()` can be run from the editor; `testChat` removes the rows it adds.
  Gemini's free tier allows 15 requests a minute, so space test calls out.
- Never leave a test row in the sheet.

## Budget rules the code relies on

- Dates are dd/mm/yyyy in the Africa/Casablanca time zone.
- Types: Expense, Income, Transfer. Accounts: Current account, Savings, Cash.
  A cash withdrawal is a Transfer from Current account to Cash.
- Every expense has a subcategory from the `Subcategories` tab; categories come from `Categories`.
- Planned payments put the exact `Recurring` item name in column I (Recurring item).
- University card: lunches are Restaurants & cafés > Work lunch, Current account; a top-up costs 1%
  (0.50 MAD on 50), logged as Fees & loans > Top-up fees, added as a linked row by the script.
- The full set of everyday rules, in plain words, is in the owner's "MyBudget handbook for Gemini".

## Gemini calls
- Every call goes through `geminiFetch_` in Code.gs: it retries 429/500/503/504 with short waits, then tries the backup models in `GEMINI_BACKUPS`. Don't call the Gemini URL anywhere else.
- Actions that ask Gemini (`ask`, `chat`, `parse`, `log`, `hear`, `understand`) run once per `requestId` through `once_`: the phone resends a request when an answer gets lost, and the repeat must get the first answer, never save twice.

## Log or ask: Gemini does the understanding
- The owner's rule: let the AI understand what he means. Don't add word rules (regexes for yes/no, names,
  stutters, repeated prices, accounts) to the app or the script to guess his meaning.
- Each message goes to the `understand` action with the words as said, the last turns of the conversation
  and the entry waiting for his OK. Gemini answers with an action (entry, save, cancel, question, edit,
  delete, other) and the whole entry as it should be now. `checkEntry_` only checks it: real category and
  subcategory, one of the three accounts (Unknown means ask), a date that isn't ahead; it adds the prices up.
- Nothing is saved until he taps Save it or says yes; the app then writes with `add`. Buttons are taps, not words.
- The older `log` path below is kept only for an older live script (the app falls back on `unknown_action`).

## Prices in one message (older log path)
- geminiParse_ returns items; the script adds them up itself and also counts every number said with dirhams (or DH, MAD, grams, g). With `canConfirm`, a list of prices goes back as `missing: ['confirm']` and the app shows each item and the total before saving.
- The app checks for a new version each time it comes back on screen and reloads once the talk and form sheets are closed.
