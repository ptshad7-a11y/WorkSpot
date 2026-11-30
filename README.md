# WorkSpot

WorkSpot is a local-worker marketplace ("Find the Right Worker Near You"): a React/Vite frontend with a Node.js backend that handles authentication, the worker directory, bookings, favorites and a product catalog.

## Run locally

1. Create local environment files from the examples: `Copy-Item Backend/.env.example Backend/.env` and `Copy-Item Frontend/.env.example Frontend/.env` (PowerShell, from this folder).
2. Set `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` as described below.
3. Open two terminals in this folder.
4. In the first terminal, run `cd Backend`, then `npm.cmd install`, then `npm.cmd start`.
5. In the second terminal, run `cd Frontend`, then `npm.cmd install`, then `npm.cmd run dev`.
6. Open the local address printed by Vite, usually `http://localhost:5173`.
7. Sign in as an administrator and use the **Catalog admin** navigation item to manage categories and products. The separate customer-account admin portal is `http://localhost:5173/admin.html`.
8. Open **Products** to discover products. Product detail, cart, and wishlist are available from the navigation.

OTP codes are sent by email through Resend. Configure `RESEND_API_KEY` and `OTP_FROM_EMAIL` in `Backend/.env`; registration, password reset, and email changes use the address entered in their forms. Restart the backend after editing `.env`.

### Configure email OTP

1. Create a Resend account and verify a domain or sender address that you control.
2. Create an API key in Resend.
3. Copy `Backend/.env.example` to `Backend/.env` if you do not have a local environment file yet.
4. Set `RESEND_API_KEY` to the API key and `OTP_FROM_EMAIL` to a sender allowed by your verified Resend domain, for example `WorkSpot <verify@yourdomain.com>`.
5. Save the file and restart the backend with `npm start` from the `Backend` folder.
6. Request an OTP using an email address you can access. Check Inbox and Spam. Codes expire in five minutes.

Keep the API key only in `Backend/.env`; do not add it to frontend files or share it publicly. The `.env.example` file contains placeholders and cannot send emails until you enter your own Resend credentials.

## Google sign-in setup

1. In Google Cloud Console, create an OAuth Client ID with application type **Web application**.
2. Add `http://localhost:5173` under **Authorized JavaScript origins**.
3. Copy the Client ID (it ends in `.apps.googleusercontent.com`) into both environment files:
   - `Frontend/.env`: `VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com`
   - `Backend/.env`: `GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com`
4. Restart both the backend and Vite frontend. The same OAuth Client ID must be used in both places.

The ZIP contains `.env.example` files, not private `.env` files. Create the local files before running the backend, as described in step 1.

Google verifies the ID token on the backend. The app checks that the Google email is verified, links an exact matching existing account, creates a customer account for a new email, and refuses sign-in for blocked accounts. Do not put a Google client secret in either frontend or backend environment file for this ID-token flow.

## Frontend structure

- `Frontend/src/components/` contains shared UI components, product cards, the image cropper/uploader, and admin managers.
- `Frontend/src/pages/` contains home, authentication, profile, catalog, product detail, shopping, and catalog administration pages.
- `Frontend/src/lib/api.js` contains the shared API request helper.
- `Frontend/public/` contains the WorkSpot logo and standalone customer-account admin page assets.

## Catalog behavior

- Product and category searches, filters, sorting, and pagination run on the backend.
- Categories and products use soft deletion. Deleted or unpublished products and products in deleted categories are hidden from the store.
- Product images are center-cropped and resized in the browser before the server stores them under `Backend/uploads/products/`.
- Cart records store product IDs and quantities. The backend recalculates prices from product data, validates stock and quantity limits, and offers `/api/checkout/validate` for a final recheck. This module does not create or charge orders.
- Product/category data is stored in `Backend/data.json` for this local project.

## Find Worker page

The Find Worker page (`#workers`, optionally `#workers?service=Plumbing`) follows the Figma design: a category heading, a search bar, a four-column grid of worker cards (badge, verified tick, area and distance, rating, skill chips, "From ₹/visit", **View Profile** and **Book Now**) and numbered pagination with previous, next and refresh buttons.

- `GET /api/workers?q=&service=&sort=&page=&limit=` searches name, category, title, area, badge and skills. `sort` is `rating` (default), `distance`, `rate` or `experience`. Pages hold 12 workers.
- `GET /api/workers/:id` returns one worker. `GET /api/workers?ids=a,b` returns several (used by Favorites).
- The directory is the 128 seeded workers in `Frontend/src/data/workers.json` (16 for each of the 8 categories) plus any customer who adds a work profile under **My Work**. Both kinds can be viewed, favorited and booked.
- To show a real photo on a card, put the image in `Frontend/public/workers/` and set `"photo": "/workers/girish-nambiar.jpg"` for that worker in `workers.json`. Without a photo the card shows the worker's initials.

## Bookings and worker favorites

- Signed-in customers can request a worker. The backend validates the worker, contact details, address, issue description, and requested date, then stores the request in `Backend/data.json`.
- Customers can view their own booking history and cancel requests that are still Requested or Accepted.
- Administrators can open Catalog admin → Bookings to search, paginate, and update booking statuses. Results are sorted newest first by the backend.
- Customers can save or remove worker favorites from a worker card or worker profile. The saved worker IDs are attached to the customer account and shown at `#favorites`. The header heart opens worker favorites; product wishlist remains in the store shopping area.
- Administrators can suspend or restore categories. Products under a suspended category are hidden from customer listings until the category is restored. Category search, pagination, and latest-first ordering are handled by the backend.

Keep `Backend/.env` private. Never commit it or share a ZIP containing credentials publicly.
