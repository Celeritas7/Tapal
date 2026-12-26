# Tapal — parcel labels

Printable address labels for Indian parcels, plus a shipment log. Single static
HTML file, no build step, backed by Supabase.

- Address book, saved once and reused
- **Country-aware address forms** — pick the country first and the form
  changes shape: India asks for PIN → flat/building → area → landmark → town
  → district → state; Japan asks for 〒 postal code (3-4) → prefecture →
  city/ward/town → chome-banchi-go → building + room; US/UK/Singapore/
  Australia/UAE each get their own fields and postcode rule. Postal lookups
  fill the rest for India (India Post) and Japan (zipcloud). Cards and labels
  print each address in that country's line order
- A4 label sheets — 2-up for cartons, 4-up for small boxes, 1-up extra large
  for Yamato 140/160 and other big cartons (also used automatically when
  printing for a single recipient)
- Boxed PIN digits in the format postal sorters read fastest; a large 〒 /
  POST CODE line for addresses abroad
- Per-recipient FRAGILE band with a broken-glass mark, handling instructions
  and precaution tags (GLASS · काँच / THIS SIDE UP ↑ / KEEP DRY)
- Optional duplicate slip for inside the box
- Shipment log for consignment numbers, service, cost and status
- **Download PDF** button — builds the label sheets into a PDF file directly
  (jsPDF + html2canvas from CDN, loaded on first use; needs to be online —
  offline, Print / Save as PDF still works)
- **Themes** — Post office (default), Night, Kraft paper, High contrast;
  picker in the header, remembered per device. Label sheets always stay
  white-paper black-ink regardless of theme
- **Cost estimate** — indicative counter rates (incl. GST, mid-2026) from the
  selected From address to every ticked recipient, compared across Speed Post,
  India Post Parcel, DTDC, Delhivery and Blue Dart, plus Speed Post EMS for
  international recipients. Zones are inferred from city/state/country; the
  cheapest option per recipient is highlighted. Estimates only — couriers bill
  volumetric weight (L×B×H ÷ 5000) when higher; rate tables live in `RATES` /
  `EMS` in `js/app.js` for easy updating
- **Japan courier comparison** — when the From address is in Japan, enter the
  box length, width and height (cm) and the weight, and choose home pickup or
  taking it to a counter. Each recipient in Japan gets the published fare (yen,
  tax incl.) for Japan Post ゆうパック, Yamato 宅急便 and Sagawa 飛脚宅配便,
  plus 宅急便コンパクト, ゆうパケット and レターパック when the parcel fits.
  Size class is the three-side total, moved up when the weight is over the
  class limit (Yamato, Sagawa); drop-off applies the carrier's discount
  (¥120 / ¥100 / ¥100). The cheapest is highlighted and "Use estimate" fills a
  JPY shipment. Rate tables and their sources are in `js/japan-rates.js`
  (`JP_RATES`, read 2026-12-13: Japan Post fares from 2026-10-01, Yamato cash
  fares from 2025-10-01, Sagawa regional fare pages)
- Magic-link email sign-in; access controlled by the shared
  `authentication_mode_user_roles` table — admin and operator can edit,
  viewer is read-only (browsing, selecting and printing still work), and
  emails not on the list are refused

## Layout

```
index.html                the whole app
netlify.toml              static deploy config
supabase/migrations/
  20260726062116_create_parcel_app_tables.sql
  20260726095203_rename_parcel_app_to_tapal.sql
  20260727100000_add_user_auth.sql
  20260727110000_role_based_access.sql
  20260727120000_multiple_senders.sql
  20260727130000_address_titles.sql
  20260727140000_sender_address_fields.sql
  20260905100000_international_addresses.sql   country column + free-form postal codes on tapal_addresses
js/japan-rates.js         Japan Post / Yamato / Sagawa rate tables and the quote function
tests/japan-rates.test.cjs  rate spot checks against the carriers' tables (node --test tests/*.test.cjs)
Temp/                     local scratch — gitignored, never deployed
```

## Running it

There is no build. Serve the folder:

```bash
python3 -m http.server 8000
```

Opening `index.html` as a `file://` URL blocks Supabase; the badge falls back to
device-only storage.

## Supabase

Project `wylxvmkcrexwfpjpbhyy` (**General_apps**, ap-south-1). Tables:

| Table | Holds |
| --- | --- |
| `tapal_addresses` | Address book, shared among listed members. Deletes are soft (`archived = true`). |
| `tapal_settings` | Legacy sender columns + connectivity-check ping, one row per user (`id` = the user's uid). |
| `tapal_senders` | Saved "From" profiles — one row per return address, per user. Writes are own-rows only. |
| `tapal_shipments` | One row per parcel sent. FK to addresses, `on delete set null`. |
| `authentication_mode_user_roles` | Shared access list (admin / operator / viewer), also used by the other apps in this project. Not touched by Tapal's migrations except a read-only `tapal_my_role()` helper. |

Config lives at the top of the `<script>` block in `index.html`.

### Shipment cost currency

Before deploying the client with JPY and INR postage entry, run the [shipment cost currency migration](supabase/migrations/20261125120000_shipment_cost_currency.sql) in the **General_apps** SQL Editor. It adds the nullable `cost_currency` column to `public.tapal_shipments`. Previous clients can continue saving shipments. History displays older costs with “currency unrecorded” until a currency is known.

### Enabling auth (one-time dashboard setup)

1. Apply `20260727100000_add_user_auth.sql`, then
   `20260727110000_role_based_access.sql` (`supabase db push`, or paste them in
   the SQL editor in order).
2. Authentication → Providers → **Email**: on, "Confirm email" can stay on —
   the magic link is the confirmation.
3. Authentication → URL Configuration → **Redirect URLs**: add the site URL
   (e.g. `https://<user>.github.io/Tapal/`) and `http://localhost:8000` for
   local use.
4. Open the app, send yourself a sign-in link, tap it. Access requires your
   email to be in `authentication_mode_user_roles`; rows that predate auth
   need no claiming — they are shared with every listed member.

**Do not run `supabase db pull` from this repo** — the project is shared with
~20 other apps. Write migrations by hand and `db push`, or apply from the
dashboard and mirror the SQL here.

## Security

RLS is role-based: signed-in users found in `authentication_mode_user_roles`
can read; only `admin` and `operator` can write; `viewer` is read-only; every
other email — signed in or not — gets nothing. `anon` has no table access at
all. The publishable key in `index.html` is meant to be public — it can now
only be used to request a sign-in link.

The repo and the deployed URL are safe to be public. What the magic link
protects is your mailbox: anyone who can read your email can sign in as you.

## Deploying

Any static host. GitHub Pages: Settings → Pages → deploy from branch root.
Netlify: `npx netlify-cli deploy --prod --dir .` or drag the folder onto
https://app.netlify.com/drop. After moving hosts, add the new URL to the
Supabase redirect list (auth setup step 3).

## Printing

Desktop or mobile, the button is the same. On a phone, **Print / Save as PDF**
opens the share sheet where "Save as PDF" is one of the destinations. The `@page`
rule pins A4, so output is correctly sized regardless of the device that made it.

Print at 100% scale — "fit to page" will shrink the labels and throw off the
physical dimensions.

Fragile is per recipient: tick **Fragile** on an address row, or use the
checkbox in Print options to set every row at once. The Hindi line on the band
renders from system fonts; on the rare machine without a Devanagari font it
prints as boxes — the English instructions still carry the meaning.


## Phases

Phase 1 — **Labels that print** *(done)*
A4 sheets 2-up and 4-up, dashed cut lines, post-stripe edge, PIN boxes, contents line,
FRAGILE handling band (ISO 780 broken-glass mark), duplicate slip for inside the box.

Phase 2 — **Saved data + sync** *(done)*
Supabase (PostgREST, no SDK) for senders, address book and shipment log, with a
device-only localStorage fallback when offline.

Phase 3 — **Sign-in and roles** *(done)*
Full-screen sign-in gate: Continue with Google, or a one-time email link.
Roles admin / operator / viewer — viewers browse and print but cannot edit.

Phase 4 — **Multiple senders** *(done)*
Several From addresses, pick which one today's parcels go from, or post a parcel
between your own addresses (Japan to India).

Phase 5 — **International addresses** *(done)*
Country is the first field and rebuilds the form to that country's postal system
(IN / JP / US / UK / SG / AU / AE). PIN and 〒 lookup auto-fill state or prefecture
and city. Cards and labels print in that country's line order.

Phase 6 — **Yamato 140 output** *(done)*
Extra-large single label per A4 for Yamato 140 / 160 and other big cartons.

Phase 7 — **Edit windows + themes** *(done)*
Add and edit open in a centred overlay instead of pushing the page down.
Eight themes: Post office, Night, Slate, Kraft paper, Indigo mail, Sakura, Forest,
High contrast. Front end split into css/ and js/ for maintenance.

Phase 8 — **Customs paperwork** *(worksheet and carrier handoff implemented)*
For one India–Japan destination, Home offers an optional itemized worksheet with quantities, unit prices and declared totals. Preview, download or print it after the address sheets. Worksheet entries belong to the current parcel and editor session. Japan Post generates official declarations through International Mail My Page. India Post provides its own CN22/CN23 form service. Tapal links to the sender’s carrier for completion.

Phase 9 — **Consignment barcode labels** *(implemented)*
After booking, open History and choose **Barcode label** beside a saved consignment number. Preview, print or download the separate Code 128 reference sticker. It encodes the exact saved number and supports up to 48 printable ASCII characters.

Phase 10 — **Bilingual Japanese address labels** *(implemented)*
For a Japanese sender or recipient, enter the address in Japanese and optionally add its romaji spelling. The label prints both with one postal code. Apply `20261126010000_tapal_address_romaji.sql` before saving romaji to the cloud.

Phase 11 — **Address book housekeeping** *(implemented)*
In Address book, export active recipients as CSV or import a file with the same headings. Exact duplicates, including archived matches, are skipped. Archive a recipient to remove it from parcel selection, then use Archived recipients to restore it. Device copies stay on that device.

Phase 12 — **Carrier tracking lookup** *(requires Netlify Functions setup)*
Signed-in members can paste a consignment number in History to check its status through EasyPost. The result is displayed separately from the saved shipment status. Configure EASYPOST_API_KEY as a server-side Netlify Functions secret and deploy the function with the site. Use an EasyPost test key and test tracking numbers for acceptance before enabling production tracking. Carrier identification and coverage depend on the provider. Static-only hosts can still use manual tracking.

Phase 13 — **Cost estimate into the log** *(implemented)*
Choose **Use ₹… estimate** for a service and recipient. History opens an editable shipment with the calculated central estimate rounded to the nearest ₹5, alongside the selected recipient and service. Confirm the actual postage paid before saving.

Phase 14 — **Fixes and accessibility** *(implemented)*
Viewers choose From among every member's saved senders, so they can print without an address of their own. Admins and operators still see only their own. Address and sender windows show problems beside Save and put the cursor on the field to fix. Tab stays inside an open window, Escape returns to the button that opened it, and Enter in a text field saves. An expired or failed sign-in link says so on the sign-in screen. Server and network failures read as plain sentences; the raw response goes to the browser console. Label stripes always print in post-office red and blue whatever the theme, and unused slots on a sheet print no stripe. An Indian district named like its town prints once, and switching country in a form keeps fields the other country didn't show. Tabs work as a keyboard tab list (arrow keys, Home, End). Checkboxes follow the theme colour, and buttons and checkboxes are larger on touch screens. `tests/browser/phase14-acceptance.cjs` checks these in Chromium.

Phase 15 — **Japan → India postage** *(implemented)*
With a From address in Japan, the cost estimate shows Japan Post prices to each recipient in India: EMS, international parcel by air and by sea, Air Packet (国際エアパケット, tracked) and small packet (小形包装物, untracked to India). It uses the zone 2 tables and India's limits: parcels up to 20 kg, EMS up to 30 kg, and small packets up to 2 kg and 90 cm. Japan Post raises these prices on 1 February 2027 (Japan time). Until then each price shows the new one underneath, and on that date the estimate switches tables by itself. Economy air (SAL) is left out because Japan Post has suspended it. **Use … estimate** still opens a JPY shipment in History. Both tables and their sources are in `js/japan-rates.js`; recheck them there if Japan Post announces another change.

Phase 17 — **Everyday speed** *(implemented)*
Recipients you've sent to come first, newest first, in the Address book and in Home's To list, and each address card shows when you last sent there. The Address book has a search box (name, town, PIN, phone or any part of the address); Home's To list gets one once it holds eight or more choices, and ticked recipients stay visible while you search. Every card has **Copy**, which copies the address as plain text for a courier form or a message. Label size and the inside slip are remembered on each device. When you come back to the tab after 30 seconds or more, Tapal reloads shared data so other members' changes appear, except while a form, a shipment entry or the print preview is open. With several recipients ticked, each can have its own contents line; it prints on that recipient's label and slip, and History fills it in when you record that parcel. A note under the contents line says it prints on the outside of the box. `tests/browser/phase17-acceptance.cjs` checks these in Chromium.

## Layout

    index.html            markup only
    css/theme.css         tokens + the eight themes
    css/app.css           app chrome, forms, entries, log, sign-in gate, edit windows
    css/labels.css        A4 sheets, label geometry, handling band, @media print
    js/config.js          Supabase config, auth, REST helper
    js/countries.js       country address formats + form builder
    js/app.js             themes, boot, senders, address book, log, cost estimate
    js/labels.js          handling band, label sheets, print, PDF
    run-tapal-local.bat   double-click to serve this folder on http://localhost:5173
    supabase/migrations/  schema

Scripts load in that order and share one global scope — keep the order if you add files.
