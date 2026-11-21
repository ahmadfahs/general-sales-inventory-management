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



