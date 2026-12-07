# Mahalaxmi Agro Services (महालक्ष्मी ॲग्रो सर्व्हिसेस)

Agricultural storefront, live stock board, farmer registry, crop alerts and weather/agronomy tools
for Mahalaxmi Agro Services, Wathar Phata. Marathi and English.

Shop name, phone and address live in one file: `src/shop.ts`.

## Before the first run

Needs Node.js 24 or newer (the Firebase packages require it).

1. `npm install`
2. Copy `.env.example` to `.env` and set the `SQL_*` database values and `SESSION_SECRET`
   (and the optional Gemini / Google Maps keys).
3. Create **your own** Firebase project for Google sign-in and put its web config into
   `firebase-applet-config.json`. The file ships with placeholders on purpose.
   Add your domain under Firebase -> Authentication -> Settings -> Authorized domains.
4. `npx drizzle-kit push --config=src/db/drizzle.config.ts` to create the tables.
5. `npm run dev` (port 3000), or `npm run build && npm start` for production.

On the first request the app creates the product categories, the owner account
(`ownerEmail` in `src/shop.ts`) and the shop details. **No products, prices, stock, staff,
farmers or alerts are pre-filled.** Add the real catalogue from the Portal.

The database connection does not use SSL (`ssl: false` in `src/db/drizzle.config.ts`; the runtime pool
has no SSL option). Use a Postgres that accepts non-SSL connections, or add SSL settings before using a
hosted database that requires them.

## Put it online (Render)

`render.yaml` sets up the web server and its own PostgreSQL database in one go.

1. Put this folder in a GitHub repository.
2. On render.com sign in with GitHub, tap New -> Blueprint, and pick the repository.
3. Render asks for `OWNER_INITIAL_PASSWORD`: type a strong password. (`GEMINI_API_KEY` and
   `GOOGLE_MAPS_API_KEY` can be left empty; weather and AI search stay off until you add them.)
4. Tap Apply. When the build finishes, open the address Render shows. Portal -> sign in with Login ID `nevse`.

The server listens on the `PORT` that Render provides. Free Render plans sleep when idle (the first
visit after a pause is slow) and the free database has a time limit, so use a paid plan for the real shop.
Google sign-in still needs your own Firebase project (see above).

## Owner sign-in

First start creates one owner account: Login ID `nevse`, password `12345678` (change with `OWNER_LOGIN_ID` and
`OWNER_INITIAL_PASSWORD` in `.env` before the first start). That password is easy to guess: sign in and change it
straight away, and do not put the app on the internet with it. The owner can also sign in with Google using
the `ownerEmail` in `src/shop.ts`.

## Fill in from the Portal -> Settings

GSTIN, licence numbers and opening hours are not on the signboard, so they are left blank.
Pages hide empty fields instead of showing made-up values.

## Notes

- The owner email is set in `src/shop.ts` (`ownerEmail`).
- Map: until `SHOP_LAT` and `SHOP_LNG` are set to the real shop pin, the map pin and coordinates are hidden and
  "directions" opens a Google Maps search for the shop name and address. Weather uses an approximate Phaltan / Satara centre.
- The Kay Bee logo on the shop signboard belongs to the supplier and is not used as the shop's own logo.
