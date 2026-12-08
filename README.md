# Next.js UI Playground

A modern Next.js learning project focused on scalable UI systems, product showcase flows, Storybook, Prisma, and PostgreSQL.

## Features

* Built with Next.js App Router
* Reusable design-system components
* Product catalog and showcase pages
* Admin and user panels
* Theme customization
* Storybook for isolated component development
* Prisma ORM with PostgreSQL
* REST API routes
* Whale Pay: configurable installment plans, manual/rule-based credit and payment review. See [the development walkthrough](docs/whale-pay.md).

## Tech Stack

| Category | Technology |
| --- | --- |
| Framework | Next.js |
| UI Library | React |
| Language | TypeScript |
| Component Dev | Storybook |
| ORM | Prisma |
| Database | PostgreSQL |

## Getting Started

### Docker (complete stack)

Install Docker Engine/Desktop with Compose v2. Create `.env` from `.env.example`
and set `JWT_SECRET` to a random secret. Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000`
for local use. No host Node.js, npm install, or prebuilt output is needed:

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f nextjs-app
```

| Service | Local URL |
| --- | --- |
| Application | http://localhost:3000 |
| Swagger | http://localhost:3001 |
| Storybook | http://localhost:6006 |

Next.js and Storybook build from source in Linux stages with `npm ci`; production
services run as unprivileged users. Swagger assets are bundled locally. Documentation
ports bind to localhost. PostgreSQL is available only on the Compose network and
stores data in the persistent `postgres_data` volume. Compose uses its own database
URL; it does not connect to the external `DATABASE_URL` in your host `.env`.
`POSTGRES_PASSWORD` defaults to `postgres` for local use; use a strong URL-safe value
for deployment. Changing it does not rotate credentials in an existing volume.

The database job waits for PostgreSQL, initializes a **fresh, empty database** from
the Prisma schema, and baselines historical migrations (which begin with ALTER
TABLE rather than initial CREATE TABLE statements). Existing databases run only
`prisma migrate deploy`. A nonempty database without migration history requires
an explicit baseline before deployment; the job fails rather than resetting it.
App and worker startup wait for this job. Back up existing data before migrations.
Initialization creates schema only; store content is managed through the application.

For source changes and live previews:

```bash
docker compose -f docker-compose.yaml -f docker-compose.dev.yaml up --build
```

The development overlay mounts source, isolates Linux node_modules and Next.js
cache in named volumes, refreshes dependencies at startup, and enables file polling.
Use the same two `-f` arguments for development `logs`, `stop`, and `down` commands.
Restart the development services after changing dependencies. Rebuild production
after changing source or public build variables.

To enable the notification delivery worker, configure all three VAPID values and run:

```bash
docker compose --profile notifications up --build -d
```

SMTP credentials are needed for email OTP. Production hosting needs HTTPS and the
correct `NEXT_PUBLIC_SITE_URL`; secure authentication cookies remain enabled.
`docker compose down` keeps the database volume. `down -v` deletes it.

### Local Node.js

Install dependencies:

```bash
npm install
```

Create `.env` and set your database URL:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
```

Generate Prisma Client:

```bash
npx prisma generate
```

Run the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Project Structure

```text
app/
  api/
  cart/
  design-system/
  panel/
  products/
  search/
prisma/
  schema.prisma
```

## Database Models

* `User`
* `AdminTheme`
* `CustomerProfile`
* `Product`
* `Showcase`
* `Banner`
* `Order` and `OrderItem`
* `WalletTransaction`, `DiscountCode`, and `DiscountRule`

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/products` | Fetch product catalog |
| POST | `/api/products` | Save product catalog |
| GET | `/api/showcases` | Fetch showcases |
| GET | `/api/theme` | Fetch the store palette |
| PUT | `/api/admin/theme` | Save the admin palette |
| PATCH | `/api/app/user` | Update the user's light/dark mode |
| POST | `/api/cart/quote` | Preview checkout totals |
| POST | `/api/admin/orders/in-person` | Record an in-person sale |
| GET | `/api/user/wallet` | Fetch wallet summary, discounts, or transactions |
| GET | `/api/openapi` | Read the complete API contract |

## Scripts

```bash
npm run dev
npm run build
npm run storybook
npm run check:auth
npm run check:cart-merge
```

Authentication returns user data in JSON and sends tokens only through HttpOnly
cookies. Access tokens last 15 minutes; refresh tokens last 30 days. Each access
token is bound to the user's stored refresh-token hash, so logout and refresh
rotation invalidate the previous session. The existing single-session-per-user
storage model is retained; no database migration is needed.

Deploying the stricter token format requires existing users to log in again.
`AUTH_OTP_EXPOSE_CODE` is ignored in production. `check:auth` exercises login,
token validation, revocation, and concurrent refresh using isolated database and
email doubles; it does not modify real accounts or send email.

## API documentation and component previews

Start Next.js with `npm run dev`, then run `npm run swagger` in another terminal.
Swagger opens at `http://localhost:3001` and reads the current contract from
`/api/openapi`. Its API requests are forwarded to Next.js, including request
bodies and authentication cookies. Use `SWAGGER_PORT` to change the documentation
port and `NEXT_API_ORIGIN` to point it at another local API server. If the preferred
port is occupied, use the URL printed by the Swagger process. Docker uses a strict
port and fails on a conflict. The application also serves the same UI at `/swagger`.
If every definition returns `502 Bad Gateway`, check that Next.js is running at
`NEXT_API_ORIGIN` (default `http://localhost:3000`). If Next.js chose another port,
set that origin before starting Swagger. Definition-loading errors show the actual
upstream message directly, without Hide/Show controls. `npm run check:swagger`
tests the unavailable-upstream case, recovery, and error rendering with local Chrome.

The top dropdown separates Storefront, Authentication & Account, Cart & Checkout,
Administration, and System & Documentation. Each view has collapsed resource groups,
a tag filter, stable operation IDs, and alphabetically ordered paths. Each operation
appears once. `GET /api/openapi?section=admin` exports a section; omit the query for
the complete contract. Models remain available inside operations without expanding
the entire schema list. Swagger UI 5.36.0 is served locally, including scripts/styles,
with no external validator or CDN requests.

Run `npm run check:openapi` to check explicit route coverage, catch-all handler
matching, schema references, unique operation IDs, and complete section membership.
It also verifies examples for every documented parameter, request body and response
body against the contract. Swagger offers named request variants for multi-action
endpoints. Examples use fictional data: replace record IDs, OTP codes and browser
push subscriptions with values from your environment before using Try it out.
Responses without a body are explicitly identified; no payload is invented for them.

The contract covers catalog structure, search and review counts, offset pagination,
wallet sections, discount rules, checkout quotes, and in-person sales. For paginated
collections, request the structure count first and then send the measured `limit`
with `offset` to the data endpoint. Reading the contract does not require a database;
executing database-backed endpoints requires a valid `DATABASE_URL`.

Run `npm run storybook` to open component previews at `http://localhost:6006`.
Storybook uses local sample data and does not require the application database.
The direction toolbar switches between Persian RTL and English LTR. Examples include
semantic headings, clipped text with the shared tooltip, full explanatory text,
order status, color quantities, product ratings, empty states, and content loading.
In the Loading story, toggle `isLoading` to compare the skeleton with the real form.

Run `npm run build-storybook` to generate the static preview in `storybook-static`.
Storybook and its official addons are pinned to 11.0.3. Docker builds this output
automatically; the development overlay serves live stories instead.

## SEO regression checks

Use Node.js 22.19 or newer and an installed Google Chrome for the pinned Lighthouse
audit. The production application needs its normal database and theme configuration.

```bash
npm run build
npm run check:seo
# Full sitemap coverage before release:
npm run verify:seo
# Check a deployed build and include an affected route:
npm run check:seo -- https://your-store.example /products/example
```

`check:seo` starts the current production build when no origin is supplied. It checks
public static pages and one URL per dynamic sitemap route family on mobile and desktop;
`--all` checks every sitemap URL. Public pages must score exactly 100/100 in Lighthouse
SEO, with valid metadata, canonical links, headings, image alternatives, and JSON-LD.
Reports and their URL/device/version details are saved in `artifacts/seo/`.

The cart is checked separately: its deliberate `noindex` reduces the raw Lighthouse
score. Crawling stays allowed so search engines can read that directive. The check
preserves `noindex` and fails for any other scored SEO failure or a robots.txt block
that prevents reading it; it never relabels the raw score as 100. Private routes must
stay out of the sitemap. A failed page request, invalid metadata, or browser error fails
the check. Use a populated database to include the dynamic catalog routes.
