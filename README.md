# NAFAS · نفس

[Visit the store](https://nafas-engh.onrender.com/) · [Design an air freshener](https://nafas-engh.onrender.com/nafas/personnalisation) · [Instagram](https://www.instagram.com/nafas_carparfumes/)

I built NAFAS for a Tunisian business that sells car fragrances and cleaning products. The owner used to take orders through Instagram. The tricky part was keeping track of which design went on each side of a custom air freshener. Now the customer can preview both sides, and the owner gets the files with the order.

The storefront is in French and prices are in Tunisian dinars (TND). The owner supplied the product images. I worked on the storefront, admin dashboard, API and deployment, with some AI assistance for coding, debugging and testing.

## How ordering works

Customers can search the catalog, save favorites and check out as guests or with an account. Signed-in customers can see their order history. Guest orders stay linked to the original browser session.

For a custom air freshener, choose **Ronde** or **Rectangulaire**, select a fragrance and upload the **Recto** and **Verso** designs. Each side has its own framing and zoom. The minimum is **30 pieces per custom design**. Ready-made products can be sold individually.

The uploader accepts JPEG, PNG and WebP files up to 10 MiB and 32 megapixels per side. The store saves the originals and previews separately. Unsubmitted drafts expire after 30 days.

**Cash on delivery** creates a real order. The server checks stock, pricing, coupons, shipping and artwork ownership before saving the order and updating inventory in one MongoDB transaction. A repeated request with the same ID returns the existing receipt. Cancelling an order restores stock for existing variants. Delivered and cancelled orders are final.

**Online payment is a simulation.** It collects no card details, reserves no stock and stays out of fulfillment and revenue. Use a local database for test orders.

## Admin access

### First admin on a new database

Every registration creates a customer. There’s no default admin account or shared password. For the first admin, you need access to the database used by that deployment.

1. Register your own account on the store you’re setting up. In **Mon compte**, copy **Identifiant du compte**, then sign out.
2. In MongoDB Atlas, open **Data Explorer** for the cluster connected to that store. Open the **users** collection in the application database. The default is **nafas** unless the connection string names another database.
3. Filter by `{ "_id": "YOUR_ACCOUNT_ID" }`, replacing the placeholder with the copied ID. Check that the email belongs to you.
4. Edit only the **role** field on that document. Change the string `customer` to `admin` and save.
5. Sign in again and open `/admin`. On the deployed site, use [Sign in](https://nafas-engh.onrender.com/login) and [Administration](https://nafas-engh.onrender.com/admin).

A direct database edit changes the role without ending existing sessions. Use a new account you control. For a local setup, you can also run `npm run admin -- ACCOUNT_ID` from the project root while MongoDB is running. The [admin script](backend/admin.js) updates the database selected by `MONGODB_URI` or the local default and clears that account’s sessions. Check the target first. Promoting a local account won’t change a separate Atlas database.

### Give another user admin access

Once you have an admin, you can manage access from the dashboard without opening Atlas again.

1. Ask the person to register and confirm their account ID with you.
2. Go to **Administration → Utilisateurs** (`/admin/users`). Search for their email or ID and expand the account.
3. Check the ID, choose **Nommer administrateur**, then **Confirmer**. The user needs to sign in again.

Use **Retirer le rôle administrateur** to reverse the change. You can’t change your own role from this screen. Only grant access to people you trust with customer details and private artwork.

## Running the store

| Dashboard section | What the owner can do |
| --- | --- |
| Commandes | Review delivery details, payment method and totals. Enlarge and download each side’s original or cropped design, update order status and retry failed confirmation emails. |
| Produits | Add photos, edit variants, prices and stock, and hide or publish products. Enable personalization only for custom items. |
| Codes promo | Set a percentage, optional expiry date and usage limit. Pause codes and see how many times each was used. |
| Livraison | Set standard and express fees and the minimum spend for free standard delivery. The threshold applies after discounts. |
| Utilisateurs | Review account orders, manage roles, sign users out, disable or reactivate accounts and help with password recovery. |
| Messages | Read contact requests and see newsletter signups. The app doesn’t send marketing campaigns. |

Only one coupon applies per order. The expiry date includes the whole day in Tunisia. A confirmed order counts once, even if later cancelled. Simulations and failed checkouts don’t use up a code.

## Run locally

Use Node.js 24–26, npm and either a local `mongod` executable or a separate MongoDB replica set. Checkout uses transactions, so a standalone MongoDB server won’t work.

From the repository root, install both applications and start them together.

```sh
npm run setup
npm run dev
```

Open the [local store](http://localhost:5173/), [admin dashboard](http://localhost:5173/admin) or [API health check](http://localhost:5173/api/health). Vite forwards `/api` to Express on port 3000.

- **Local MongoDB** — With no `MONGODB_URI`, the backend starts a development replica set on `127.0.0.1:27028` and keeps data in `.local-db/`. Use it only on a trusted machine.
- **Existing replica set** — Set `MONGODB_URI` in `backend/.env`. See the [environment template](backend/.env.example). Keep development and production data separate.
- **First run** — A fresh database starts with [four NAFAS products](front/src/data/launches.ts). After that, edit the catalog in **Produits**. Restarting the server won’t overwrite those changes.

## Code and deployment

- [front](front/) contains the React and TypeScript storefront and dashboard. Vite builds the app, Tailwind CSS handles styling, React Router handles navigation and Zustand manages shopping state. See the [frontend notes](front/README.md) for the folder structure and mock mode.
- [backend](backend/) contains the Node.js and Express API, MongoDB queries, authentication, order processing and email templates.

I chose Render because I could host the Node app on its free plan and deploy updates from GitHub. Express serves the built storefront and API together. MongoDB Atlas stores the business data separately.

**This GitHub repository is public.** Keep real environment files, connection strings, API keys, database exports and customer uploads out of Git. Never put secrets in a `VITE_` variable. Anything exposed to the frontend can be read in the browser.

### Deploy a separate copy

1. Create an Atlas database user with read/write access to your application database. Use the driver connection string for `MONGODB_URI`.
2. Connect the repository to Render as a Blueprint using [render.yaml](render.yaml). Keep the repository root as the working directory. The API imports shared code from the frontend.
3. Set `MONGODB_URI` privately in Render. Allow the service’s outbound IP ranges in the Atlas project’s IP access list. Check `/api/health` after deployment.
4. Render supplies the public service URL. For a custom domain, set `PUBLIC_URL` to the exact HTTPS origin. Set up the first admin on the new database. Local users, orders and uploads don’t transfer automatically.

### Email and password recovery

Verify a sender in Brevo. In Render’s environment settings, set `BREVO_API_KEY` to the transactional API key and `MAIL_FROM` to the verified sender. Save and redeploy. The backend uses Brevo over HTTPS when that key is present. It can also use Resend or local SMTP if configured instead. A failed send doesn’t switch providers.

- **Mot de passe oublié** sends a single-use reset link that expires after 30 minutes. A successful reset signs out existing sessions. The public form gives the same response even if the address is unknown. Check the server logs and Brevo’s transactional logs if nothing arrives.
- **Admin assistance** lets an admin send a recovery link or issue an active customer a temporary password by email. The admin can’t view the password. The customer has 30 minutes to use it and then 15 minutes to choose a new password.
- **Order confirmations** go to the checkout email for new cash-on-delivery orders. The French receipt includes items, quantities, discounts, delivery details and totals. Custom orders list the shape, sides and notes. Private artwork stays out of the email.

The production server processes queued receipts automatically. Local receipt sending is off unless you set `SEND_ORDER_EMAILS=true`. An email failure doesn’t cancel an order. Check **Commandes → Confirmation par e-mail** before retrying.

## Checks

Run these commands from the repository root. For database tests, keep the local replica set running or set `TEST_MONGODB_URI` to a separate test replica set. The tests create and remove their own temporary databases.

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Frontend TypeScript |
| `npm run lint` | Frontend and backend ESLint rules |
| `npm test` | Frontend logic and API integration tests |
| `npm run build` | Production storefront build |
| `npm run test:live` | Built storefront with Express, MongoDB and separate customer and admin browsers |
| `npm run test:e2e` | Mock storefront, responsive layouts, navigation and accessibility |

The browser tests need Playwright Chromium or a browser path in `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Built by **Yessine Fathallah**.
