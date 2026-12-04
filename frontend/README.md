# Frontend Setup Guide

This guide explains how to install and run the frontend of the General Sales & Inventory Management System on your local machine.

## 1. Requirements

Before starting, make sure you have installed:

- [Node.js](https://nodejs.org/) (LTS version recommended)
- npm (included with Node.js)
- [Git](https://git-scm.com/)

Check your installations:

```bash
node -v
npm -v
git --version
```

## 2. Clone the Repository

If you haven't cloned the project yet:

```bash
git clone https://github.com/fahsahmad48-del/general-sales-inventory-management.git
```

Navigate to the frontend directory:

```bash
cd general-sales-inventory-management/frontend
```

## 3. Install Dependencies

Install the required packages:

```bash
npm install
```

## 4. Run the Development Server

Start the frontend application:

```bash
npm run dev
```

Vite will display a local URL, usually:

```text
http://localhost:5173
```

Open that URL in your browser.

## 5. Available Commands

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build the production version |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint checks |

## 6. Important Notes

- Run all frontend commands from the `frontend` directory.
- Do not upload your local `.env` file or private credentials to GitHub.
- If dependencies change, run `npm install` again.
- The backend Laravel server must also be running when frontend features require API communication.

## Verify the API connection

After completing the [backend setup](../backend/README.md), start both servers in separate terminals.

From the repository root, start Laravel:

```bash
cd backend
php artisan serve --host=127.0.0.1 --port=8000
```

In another terminal, from the repository root, start React:

```bash
cd frontend
npm install
npm run dev
```

Open the URL Vite prints and click **Check API connection**. You should see:

```text
Laravel API is connected.
```

Vite forwards `/api` requests to Laravel at `http://127.0.0.1:8000`. Both servers must remain running.

If the connection fails, confirm Laravel is running on port `8000` and restart Vite after changing its configuration.

## Troubleshooting

If you encounter dependency-related issues, try:

```bash
npm install
```

Vite uses port `5173` by default and stops if the port is busy. If you change
the port for an isolated test, update the Sanctum stateful origin to match.

## Verify the authenticated catalog with MySQL

Use a new test schema and verify Laravel resolves it before running
`php artisan migrate`. Keep the existing development database intact. In a
dedicated PowerShell process opened in the backend directory, clear an
inherited URL and select your test schema:

```powershell
$env:DB_URL = ''
$env:DB_CONNECTION = 'mysql'
$env:DB_DATABASE = '<your new test schema>'
$env:SANCTUM_STATEFUL_DOMAINS = '127.0.0.1:5173'
$env:SESSION_COOKIE = 'scrum22_test_session'
php artisan migrate:status
php artisan migrate
php artisan serve --host=127.0.0.1 --port=8000
```

Run `npm run dev -- --host 127.0.0.1` from the frontend directory, then use
`http://127.0.0.1:5173` consistently. The browser origin must match the
Sanctum setting, including the port.

1. In a fresh browser profile, open `/categories` and `/products` as a guest.
   Both should lead to login. Set up a test owner, create a test employee, and
   verify the employee can sign in. Only the owner should see **Add employee**.
2. Use the navigation and direct URLs. Create a category, rename it, and reload.
   Check that the new name persists and a blank name shows a validation error.
3. Create a product with a barcode such as `000123`. Reload and check that stock
   is zero. Submit the same SKU and barcode and check both field errors. Search
   by name, SKU, and barcode. Try a missing term and clear the search.
4. In DevTools Network, confirm the CSRF-cookie request precedes each write and
   the write carries the XSRF header. On the isolated server, also send an
   authenticated, stateful API write with a missing or mismatched token and
   no trusted Fetch Metadata origin header. Expect `419` and no database change.
   Laravel may accept a same-origin browser request based on its origin check.
5. As the employee, receive stock for the product and verify the updated stock
   and one movement in inventory history. Confirm the employee cannot submit
   employee creation.
6. Keep a catalog open in one tab and sign out from another tab on the same
   origin. Trigger a fresh search or save from the catalog tab. It should return
   to login with an expired-session message. Verify a protected direct URL is
   rejected after sign-out.
