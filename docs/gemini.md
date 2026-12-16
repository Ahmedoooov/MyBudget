# Logging through Gemini in Google Sheets (optional backup)

Gemini in Google Sheets on Android (December 2026) answers questions and makes charts,
but Google says editing the sheet needs Sheets on the web. So use this from a computer,
or if a later update lets the phone edit. The app's + button is the main way to log.

Paste this as your request in the Gemini side panel of the sheet copy, then add your expense at the end:

> Add one new row at the bottom of the Transactions tab and change nothing else.
> Columns: A ID = the highest ID in column A plus 1. B Date = today as dd/mm/yyyy (or the date I give).
> C Type = Expense, Income or Transfer. D Amount = a number, no currency.
> E Category = exactly one name from the Categories tab (Transfer for transfers).
> F Account = Current account, Savings or Cash. G To account = only for transfers, otherwise empty.
> H Note = a few words. I Recurring item = empty unless I name a planned payment.
> J Subcategory = exactly one subcategory of that category from the Subcategories tab, empty if none fits.
> Do not edit any other tab, formula or row. Show me the row before you add it.
> My entry: 45 coffee, paid cash.

Gemini doesn't save today's budget in the Daily budgets tab. Open the app once afterwards and it will.
