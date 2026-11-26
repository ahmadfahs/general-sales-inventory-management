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

If the development server is already using port `5173`, Vite may automatically choose another available port.
