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

The default `.env.example` uses SQLite for a quick local setup. For local MySQL, create a database named `general_sales_inventory` and configure `.env` with your local connection details:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=general_sales_inventory
DB_USERNAME=root
DB_PASSWORD=
```

Use your own local MySQL credentials. Keep `.env` uncommitted.

### Shared developer database (TiDB Cloud Starter)

The team uses a TiDB Cloud Starter MySQL-compatible instance for shared development data. It is separate from any store database and must contain test data only. TiDB Starter has monthly free quotas; when a free quota is reached, new connections are restricted until it resets. See the [TiDB Cloud Starter limits](https://docs.pingcap.com/tidbcloud/serverless-limitations/).

Each developer needs access to the TiDB Cloud organization and must add their current public IP address to the instance's IP access list. Do not allow all IP addresses. In the TiDB Cloud console, open the instance, select **Connect**, keep **Public**, and use the MySQL-compatible connection details. Generate and securely save the database password, and download the CA certificate for TLS.

In the instance SQL Editor, create the shared development schema if it does not already exist:

```sql
CREATE DATABASE general_sales_inventory_dev;
```

Configure each developer's local `backend/.env` using the instance details. Do not copy credentials from another developer or commit this file:

```env
DB_CONNECTION=mysql
DB_HOST=<TiDB public host>
DB_PORT=4000
DB_DATABASE=general_sales_inventory_dev
DB_USERNAME=<TiDB username, including its instance prefix>
DB_PASSWORD=<your TiDB password>
MYSQL_ATTR_SSL_CA=<absolute path to your downloaded CA certificate>
```

On Windows, use forward slashes in the CA path, for example `C:/Users/YourName/certs/tidb-ca.pem`. The certificate path is local to each developer's machine. Keep the CA certificate file; do not paste its contents into the README. Store the password in a password manager and never commit it.

Run migrations from `backend` to initialize or update the shared development schema:

```bash
php artisan migrate
```

All developers connected to `general_sales_inventory_dev` see the same records. Use only disposable development data in this schema; coordinate before clearing or reseeding it.

### Automated test database

`phpunit.xml` sets the test database name to `sales_system_test` and uses the MySQL connection. Create this separate schema once in TiDB's SQL Editor:

```sql
CREATE DATABASE sales_system_test;
```

The test suite migrates and resets tables in this schema. Keep it dedicated to automated tests and never put shared development or store data in it. Run tests from `backend` with:

```bash
php artisan test
```

The `MySqlConcurrentOperationsTest` checks concurrent sales and stock-in behavior using independent connections. It requires the MySQL connection and a reachable test database.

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
- Developers can use their own SQLite/MySQL database or the shared TiDB development schema described above.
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

## Update a product

`PUT /api/products/{product}` requires a signed-in Sanctum session and normal
CSRF protection for SPA writes. Send all six required catalog fields. The
optional `barcode` stays unchanged if omitted. Send `"barcode": null` to clear
it, or send a string such as `"000742"` to retain its leading zeroes.

Example request for `PUT /api/products/8`:

```json
{
  "name": "USB microphone",
  "category_id": 7,
  "sku": "MIC-22",
  "barcode": null,
  "cost_price": "12.50",
  "selling_price": "18.75",
  "minimum_stock_level": 8
}
```

A successful update returns HTTP 200 and the complete product in the existing
`{ "message": "Product updated successfully.", "data": { ... } }` envelope.
The response includes the product ID, current available quantity, description,
and timestamps along with its catalog fields. Updates accept the same price,
category, and minimum stock rules as creation. A product can keep its own SKU
or barcode. Identifiers held by other products remain reserved after soft
deletion. A guest gets `401`; a missing or deleted product gets `404`; and
invalid fields return `422` with Laravel field errors.

Only the six required fields and optional barcode are writable. Stock changes
still go through inventory, and editing a current price leaves existing sale
prices and totals in their original records.

For a future concurrency check, use two independent connections to an isolated
MySQL schema to run a catalog edit and a Stock In receipt against the same
product. Check the final catalog values, stock quantity, and movement count.
The automated tests simulate competing changes around the update boundary.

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

## Sales History API

Sales history is available to every authenticated user in the store. The MVP uses one database per physical store and all authenticated users share its operational data.

`GET /api/sales?page=1&per_page=15` returns completed sales, newest first (creation timestamp descending, then sale ID descending). `per_page` defaults to 15 and must be between 1 and 100; `page` must be a positive integer. Example response:

```json
{
  "data": [
    {
      "id": 42,
      "sale_number": "SALE-20261209-AB12CD34",
      "date": "2026-12-09T10:30:00.000000Z",
      "total_amount": "30.00",
      "payment_method": "CASH",
      "status": "COMPLETED"
    }
  ],
  "meta": {
    "current_page": 1,
    "per_page": 15,
    "total": 1,
    "last_page": 1
  }
}
```

`GET /api/sales/{id}` returns one completed sale with its saved item details. Example response:

```json
{
  "data": {
    "id": 42,
    "sale_number": "SALE-20261209-AB12CD34",
    "date": "2026-12-09T10:30:00.000000Z",
    "total_amount": "30.00",
    "payment_method": "CASH",
    "status": "COMPLETED",
    "items": [
      {
        "product_id": 7,
        "product_name": "Laptop",
        "quantity": 2,
        "unit_price": "15.00",
        "subtotal": "30.00"
      }
    ]
  }
}
```

Item unit prices and subtotals are read from the sale records, so later product price edits do not change historical amounts. Product soft deletion does not remove historical sale details. A soft-deleted product's last known name is returned; if its record is unavailable, the name is `Deleted product`. Unauthenticated requests return `401`, and an unknown or non-completed sale ID returns `404`.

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



