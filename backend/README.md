# Backend – General Sales & Inventory Management System

The backend is built with **Laravel 13** and **PHP**. It handles business logic, database operations, authentication, and API endpoints.

## Requirements

- PHP 8.3+
- Composer
- MySQL

## Installation

### 1. Navigate to the Backend Directory

From the project root:

```bash
cd backend
```

### 2. Install Dependencies

```bash
composer install
```

### 3. Configure Environment

Create your local environment file:

```bash
cp .env.example .env
```

Generate the application key:

```bash
php artisan key:generate
```

### 4. Configure the Database

1. Start your local MySQL server.
2. Create a database named `general_sales_inventory`.
3. Open the `.env` file.
4. Configure your database credentials:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=general_sales_inventory
DB_USERNAME=root
DB_PASSWORD=
```

Use your own local MySQL credentials.

### 5. Run Migrations

```bash
php artisan migrate
```

### 6. Start the Backend Server

```bash
php artisan serve
```

Backend URL: http://127.0.0.1:8000

## Useful Commands

| Command | Description |
|---|---|
| `php artisan serve` | Start the server |
| `php artisan migrate` | Run migrations |
| `php artisan migrate:status` | Check migrations |
| `php artisan route:list` | List routes |
| `php artisan test` | Run tests |

## Important Notes

- Never commit your `.env` file.
- Each developer must configure their own local database.
- Do not modify migrations that have already been shared and run by teammates; create new migrations instead.
- Pull the latest changes before starting work.
- Follow the team's Git branch and Pull Request workflow.

## Catalog lookup for POS

Use authenticated `GET /api/products` for the active catalog, or add an optional
`search` query parameter to match a substring in the name, SKU, or barcode.
Blank search returns the default list. Responses contain `{ message, data }`,
where `data` is an array ordered by ascending product ID. Soft-deleted products
are excluded.

| Field | JSON type | Use in POS |
| --- | --- | --- |
| `id` | integer | Stable product identifier for a cart line |
| `name` | string | Display name |
| `sku` | string | Catalog identifier |
| `barcode` | string or null | Optional identifier. Keep it as a string to preserve leading zeroes. |
| `selling_price` | string | Two-decimal display price, such as `"20.00"` |
| `quantity` | integer | Available stock at the time of lookup |

This lookup supports a cart preview. Checkout remains responsible for authoritative
prices and quantities.

## Stock In API

Run `php artisan migrate` before using receipt retry protection. The new migration preserves existing stock movements.

`POST /api/stock-in` requires an authenticated session and this JSON body:

```json
{
  "receipt_id": "a1b2c3d4-1234-4567-89ab-123456789abc",
  "product_id": 1,
  "quantity": 5
}
```

Generate one UUID per receipt and keep it when retrying an unconfirmed request. Repeating the same ID, user, product, and quantity returns the original `201` response without changing stock again. A separate delivery must use a new UUID, even when its product and quantity match an earlier delivery.

`quantity` must be a positive JSON integer, such as `5`. Booleans, quoted numbers such as `"5"`, and floating-point values such as `1.5` or `5.0` are rejected with a `422` quantity validation error.

The resulting stock cannot exceed `4,294,967,295` units, matching the MySQL unsigned integer columns. Laravel checks remaining capacity while holding the product lock and returns a `422` quantity error without changing stock or movement history if the receipt exceeds it. Reaching the limit exactly is allowed; replaying an existing receipt still returns its original result.

Reusing an ID for another user, product, or quantity returns `409`. Missing or invalid IDs return `422`. Receipt identity and the original response are saved with the stock movement in the same database transaction; a unique database index prevents duplicate IDs.

## Inventory History API

`GET /api/inventory/movements?page=1` requires a signed-in session. Owners and employees can read store history. It returns `data` with movement references, types, quantities, before/after stock, ISO timestamps, product name/SKU/deletion status, and the recording user's ID/name. Deleted products remain visible in historical records.

Results are ordered by date descending, then ID descending, with 25 records per page. The response includes Laravel pagination `meta` (`current_page`, `last_page`, `per_page`, `total`) and links. Invalid page parameters return `422`; signed-out requests return `401`. Receipt retry data, user email/password, and product prices are excluded. No new migration is required for this read endpoint.

## Backend Structure

```text
backend/
├── app/
├── bootstrap/
├── config/
├── database/
├── public/
├── resources/
├── routes/
├── storage/
├── tests/
├── .env.example
├── artisan
├── composer.json
├── composer.lock
└── README.md



