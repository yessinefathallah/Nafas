# NAFAS · نفس

The storefront, checkout and administration run against an Express API and MongoDB by default. The French interface uses Tunisian dinars. This repository contains the Vite application in [front](front/) and the Node service in [backend](backend/). Run commands from the repository root.

## Start locally

Use Node.js 24 or later with npm and a local `mongod` executable, or provide a MongoDB replica set through `backend/.env`. Dependencies are already installed in the working copy. On a new checkout run `npm run setup` once.

```sh
npm run dev
```

Open [the store](http://localhost:5173/) or [the API health check](http://localhost:5173/api/health). Vite proxies requests under `/api` to Express on loopback port 3000. Ctrl+C stops the stack.

By default the server runs a single-member development replica set bound to 127.0.0.1 on port 27028. Data lives under `.local-db/` and survives restarts. This instance is for a trusted development machine only. Any local process with access to that port can read or change its data. Keep the directory private, backed up and out of source control. An existing MongoDB service on 27017 stays separate.

The first startup seeds four NAFAS products from the [freshener](https://www.instagram.com/nafas_carparfumes/p/Dg8L6q3jdQm/) and [car care](https://www.instagram.com/nafas_carparfumes/p/DgXX_bmDR1l/) posts. Verify all prices, stock, scents and delivery terms before taking real orders. Catalog edits persist. Old browser-only demo data stays separate and is never uploaded automatically.

## Grant yourself admin access

1. [Register](http://localhost:5173/register) with your own credentials. Open [Mon compte](http://localhost:5173/account) and copy the value beside **Identifiant du compte**.
2. With the server running, open another terminal in this project. Replace ACCOUNT_ID with that UUID and run `npm run admin -- ACCOUNT_ID`.
3. [Sign in again](http://localhost:5173/login) to open [Administration](http://localhost:5173/admin). A role change revokes old sessions. Use `npm run admin -- ACCOUNT_ID revoke` to remove admin access.

Only promote an account whose ID and owner you have verified. There is no default administrator password. Registration always creates a customer, and every admin operation checks the role on the server.

## Manage registered accounts

Open **Administration → Utilisateurs** at `/admin/users`. Search by name, email, phone number or account ID. Expand a row to review orders placed while signed in. Guest orders are excluded even when an email matches. Confirm the account ID directly with the owner before granting administrator privileges. The directory never returns password hashes, salts or reset tokens.

Administrators can send a recovery email, end sessions, change another account’s role or disable and reactivate it. Access changes invalidate sessions and outstanding recovery links. Disabling keeps order history and prevents login and password recovery. Reactivation preserves the previous role. Your own account is protected from these dashboard actions.

For active customers, **Envoyer un mot de passe temporaire** sends a random password directly to the registered address. Once the provider accepts the email and the account update succeeds, previous credentials and sessions stop working. The one-use password expires after 30 minutes and grants only a 15-minute password change. Sign in again with the new password. If the email is delayed or the change screen closes, use **Mot de passe oublié**. Administrators cannot see the temporary password.

## Store operations

- Manage products, variants, prices, stock, photos and publication in **Produits**. Stock and version checks prevent a stale editor from overwriting a more recent purchase.
- Custom fresheners come in round or rectangular shapes. Each custom order line requires at least 30 units. Leave personalization unchecked for ready-made models sold individually.
- **Codes promo** lets administrators create, edit, pause and reactivate a code. Use up to 40 letters, digits, hyphens or underscores and a discount of 0.01–100%. Codes are case-insensitive. Only one applies per order, before shipping. Expiration is inclusive in Africa/Tunis time. A blank date or global usage limit leaves that restriction off. The server checks the code and counts each received order once in the checkout transaction, including orders later cancelled. Previews, retries, failed orders and simulations do not consume uses. Existing codes are initialized from order history on startup.
- **Livraison** controls standard and express rates, the optional free standard delivery threshold after discounts and the cart progress bar. Defaults are 8 TND standard, 15 TND express and free standard delivery from 120 TND. Saved changes apply to new orders.
- **Commandes** shows customer and delivery details, instructions, items, prices, discounts, payment method and status. Open a personalized line to inspect both files, compare original and cropped images and download them. The dashboard refreshes orders every 30 seconds.
- Cash on delivery creates an order and decrements stock in one MongoDB transaction. The API checks prices in millimes, stock, promotion, shipping and file ownership. Retrying a submission with the same request ID returns the same receipt. Cancelling returns stock for existing variants once. Delivered and cancelled orders are final.
- Online payment remains a simulation. It collects no card details, reserves no inventory and is excluded from fulfillment and revenue. No payment or carrier integration is configured.
- **Messages** lists contact requests and newsletter signups. These are stored in MongoDB. No marketing mail is sent.
- Signed-in customers can access their history across devices. Guest orders belong to the guest session. Signing out or losing the cookie ends access to that guest session. Sessions expire after 30 days.
- Uploads support JPEG, PNG and WebP, up to 10 MiB and 32 megapixels per side. Original files and previews are separate private database documents. Drafts expire after 30 days. Submitted artwork stays attached to its order. Only the owner and authorized administrators can access submitted artwork.

## Configuration and deployment

### Render and MongoDB Atlas

1. Push this directory to a private GitHub repository, including both lockfiles, both application folders and [render.yaml](render.yaml). Use Git so [.gitignore](.gitignore) applies. Check the staged file list with `git diff --cached --name-only`. Never upload a ZIP of the working folder, database exports, customer files or real environment files.
2. In Atlas, create a database user with readWrite access to the `nafas` database. Rotate any previously shared password. Copy the Drivers connection string, percent-encoding special characters in the credentials. An omitted database name defaults to `nafas`. Keep this string in Render only. Leave local development on its own database.
3. In Render, select **New → Blueprint**, connect the repository, and supply `MONGODB_URI` in the private prompt. The Blueprint selects a free web service in Frankfurt for evaluation. Review capacity, uptime, region and backups before taking orders. The deployment builds both folders together because the backend imports shared frontend code. Express serves the store and API on one origin.
4. Copy all outbound ranges from the service’s **Connect → Outbound** panel into the Atlas project IP access list. Retry the deploy if Atlas blocked the initial connection. Use the generated HTTPS URL to check `/api/health` and the storefront. Render supplies the default origin and port. For a custom domain, set `PUBLIC_URL` to its exact HTTPS origin and redirect alternate domains to it.
5. A fresh database initializes the catalog and default settings independently of your laptop. Existing users, admin privileges, orders and uploads are not transferred. If retaining business records, arrange a private migration before seeding. For a new database, register the owner and follow the admin instructions above using a trusted shell connected to that database. Never put a password in a shell command or a Vite variable.
6. Configure password recovery below. Configure backups, restore tests, retention, monitoring and legal notices before launch. Online payment is still simulated.

Other production hosts must supply `NODE_ENV=production`, `PUBLIC_URL`, `MONGODB_URI` and a MongoDB replica set or sharded cluster. Run `npm run setup` with development tools available, then `npm run build` and `npm start`. Production binds to all interfaces. Restrict inbound access to the HTTPS reverse proxy. Only on Render does Express trust the nearest proxy for rate limiting. See the [settings template](backend/.env.example).

## Order confirmations

New cash-on-delivery orders schedule a French HTML and plain-text receipt for the checkout address. Guest and signed-in orders are included. Simulations and older orders are excluded. The message uses the official logo, public product images, item and variant details, quantities, prices, discounts, shipping, delivery address, instructions and total. Custom items include shape, sides and design notes. Artwork files and private preview URLs never appear in the message.

The production server processes pending emails from MongoDB every five seconds while awake using the same mail settings as password recovery. Local sending is off unless `SEND_ORDER_EMAILS=true` is set. Use an isolated database for testing. Order creation does not wait for email delivery. Temporary errors retry after 30 seconds, 2 minutes and 5 minutes. Check **Commandes → Confirmation par e-mail** for the provider acceptance status or retry a failed send. Acceptance does not guarantee inbox placement. Check provider logs for delivery or bounce details.

## Password recovery on Render

1. In Brevo, verify a sender email under **Senders, Domains & Dedicated IPs**. Set the name to NAFAS. Confirm transactional sending is enabled and create a Brevo API key with permission to send transactional emails.
2. In Render → web service → Environment, set `BREVO_API_KEY` to the private API key and `MAIL_FROM` to the verified email address (or `NAFAS <verified-sender@example.com>` with the real address). Save and deploy. Never use a frontend variable for the key. Render supplies the site URL automatically unless you set `PUBLIC_URL` for a custom HTTPS domain.
3. Request a reset at `/forgot-password` for an existing store account. Check Brevo → Transactional → Logs for delivery. The form deliberately gives the same response for unknown addresses and delivery failures. Render logs record only the provider failure category or HTTP status. Links expire after 30 minutes, work once and revoke existing sessions on success.

The backend selects Brevo over HTTPS first, then Resend if only `RESEND_API_KEY` is configured. Remove unused credentials and replace any Resend test sender before using Brevo. A failed request never retries through another provider. With neither key, local development can use `SMTP_URL`, `MAIL_FROM` and `PUBLIC_URL=http://localhost:5173`. Render Free blocks conventional SMTP ports.

## Verification

Keep the development stack running for the database tests. `TEST_MONGODB_URI` can point at a separate test replica set. Test fixtures use random database names and remove only their own databases. Browser tests require Chromium from Playwright or the `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` environment variable.

| Command | Coverage |
| --- | --- |
| `npm run typecheck` | Strict TypeScript |
| `npm run lint` | Frontend and backend |
| `npm test` | Frontend unit and catalog tests, API access, sessions, totals, stock races, cancellation and duplicate requests |
| `npm run build` | Connected storefront |
| `npm run test:live` | Built storefront, Express and MongoDB with separate customer and admin browsers |
| `npm run test:e2e` | Dedicated mock build for responsive, keyboard, accessibility, history and performance checks |

See [frontend notes](front/README.md) for styling and the offline fixture mode.
