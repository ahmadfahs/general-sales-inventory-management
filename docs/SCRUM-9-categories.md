# SCRUM-9: Create and edit product categories

The integration notes below describe the original SCRUM-9 delivery. SCRUM-22
mounts this page in the authenticated layout and uses the shared Axios client.
See the [current browser verification steps](../frontend/README.md#verify-the-authenticated-catalog-with-mysql).

## Scope and API contract

This feature lists categories, creates categories, and edits category names.
Category deletion, products, and inventory are outside this change.

| Method | Endpoint | Response |
| --- | --- | --- |
| GET | `/api/categories` | 200: `{ "message": "...", "data": [...] }` |
| POST | `/api/categories` | 201: `{ "message": "...", "data": { ... } }` |
| PUT | `/api/categories/{id}` | 200: `{ "message": "...", "data": { ... } }` |

POST and PUT accept `{ "name": "Electronics" }`. Laravel trims surrounding
whitespace and validates a required string of at most 255 characters, matching
the migration's VARCHAR length. Duplicate category names are allowed.
Only validated name input is saved; other request fields are ignored.

Each category contains `id`, `name`, nullable `description`, `created_at`, and
`updated_at`. The schema includes description as specified in TDD v1.3; this
ticket does not expose description editing. Renaming preserves the description.
The product relationship is deferred until the Product model exists.
All authenticated store users share the same category list, ordered by ID.

Validation returns Laravel's standard 422 `message` / `errors` response.
Missing category IDs return 404. Guests receive 401. API exceptions are rendered
as JSON even when the caller omits the Accept header.

## Authentication integration: incomplete

No Sanctum package, login route, user provisioning, or authentication system was
added. The category route group currently uses Laravel's existing `auth`
middleware so business data is not publicly exposed during development.

The default session guard is not a completed SPA authentication integration.
Real browser access remains unavailable until the authentication owner provides
the team's login/session flow. Backend tests use `actingAs(User::factory()->create())`
with the existing guard and do not prove browser authentication works.

The authentication owner must:

- Install/configure the agreed Sanctum foundation in their task.
- Change the category route group's middleware to `auth:sanctum` when available.
- Configure stateful SPA requests, CSRF, cookies, and the allowed local/LAN origins.
- Connect frontend requests to the shared authenticated HTTP client, including
  CSRF initialization and the X-XSRF-TOKEN header for writes.
- Run real-session tests for authenticated access, logout, and guest rejection.

`backend/bootstrap/app.php` only adds API route registration and API JSON-error
handling, including preventing an API guest request from redirecting to a
nonexistent login route. Web routes retain Laravel's normal login redirect behavior.

## Frontend integration: independent and unmounted

`frontend/src/pages/CategoriesPage.tsx` exports the feature page.
`frontend/src/components/CategoryForm.tsx` provides the shared create/edit form.
`frontend/src/services/categories.ts` contains the typed API service.

The application entry point, App component, router, navigation, Vite configuration,
and dependency manifests are unchanged. No temporary mounting was added, so there
is nothing to remove from the entry point during integration.

The shared-shell owner should mount CategoriesPage inside the authenticated
layout at the team's category route. The page defaults to same-origin `/api`
requests and includes credentials. It does not initialize authentication or CSRF.
For a shared fetch-compatible client or a different API base URL:

```tsx
import CategoriesPage from './pages/CategoriesPage'
import { createCategoriesApi } from './services/categories'

// Construct once, outside rendering (or memoize), to keep the api prop stable.
// sharedFetch must return Response and preserve the request's AbortSignal.
const api = createCategoriesApi(sharedFetch, '/api')

// Inside the shared authenticated shell:
<CategoriesPage api={api} />
```

The client must preserve the JSON request headers while adding CSRF headers.
The shell owns redirecting unauthenticated users to login. The feature displays
401/419 feedback but does not introduce its own routing or auth state.

Configure same-origin API forwarding or the team's approved CORS/development
proxy before browser testing; no hardcoded localhost URL or proxy was added.
Tests or previews may pass a mock `CategoriesApi` object without changing routing.

Styles are scoped under `.categories-page`. Tailwind is not installed in the
current checkout, so no styling dependencies or shared configuration were added.
The shared-shell owner can replace these scoped rules with the team's Tailwind
styles when that foundation lands.

## Database and verification

The new migration adds only the categories table. Existing migrations and local
environment configuration are unchanged. Apply it with `php artisan migrate`
against the team's intended database during integration. No development database
migration was run as part of this implementation; tests use isolated in-memory
SQLite through the existing PHPUnit configuration.

Backend checks: `cd backend` then `php artisan test`.
Frontend checks: `cd frontend` then `npm run build` and `npm run lint`.

On this workstation, an inherited `DB_URL` overrides PHPUnit's empty URL and
selects an unsupported JDBC driver. Run tests from a dedicated PowerShell process
with `$env:DB_URL = ''` before `php artisan test` to use the configured in-memory
SQLite database. This process-only override does not edit `.env`, `.env.example`,
PHPUnit configuration, or the machine's persistent environment.

Verification on November 25, 2026:

- Backend suite: 21 tests passed, 138 assertions (19 category cases and 2 existing tests).
- Frontend build: passed, including TypeScript checks for the unmounted feature.
- Frontend lint: passed.
- Laravel Pint on the seven added/modified PHP files: passed.
- Route inspection: exactly GET/HEAD, POST, and PUT category routes, all guarded by `auth`.
- No browser end-to-end test or MySQL migration was executed.

Category feature tests cover authenticated/guest access, shared listing, empty
listing, creation, editing, whitespace normalization, invalid inputs, the name
length boundary, duplicate names, missing IDs, persistence on later reads, and
preservation of IDs/descriptions/other categories.

No frontend test runner is currently installed. The build type-checks the new
TSX and API service, but the production bundle still mounts the existing app.
Build and lint do not establish rendered/browser behavior. After shell and auth
integration, verify in the browser:

- Owner and employee can load categories; guests cannot access the page/API.
- Create a category, refresh the page, and confirm it is still present.
- Edit a category, refresh, and confirm the new name and unchanged ID.
- Reject empty/whitespace-only names and display server validation feedback.
- Allow duplicate names and preserve entered text when a save fails.
- Cancel editing without saving; prevent repeated submissions while saving.
- Verify loading, empty, success, retry, network-error, and expired-session states.
- Verify labels, keyboard access, focus visibility, and layout inside the shared shell.
- Confirm persistence on MySQL and cookie/CSRF behavior on the supported local/LAN setup.
