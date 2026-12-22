# Store Management landing page

SCRUM-55 introduces the General Sales & Inventory Management System and shows the current catalog, inventory, and sales workflows. Dashboard & Reports shows sales trends, payment totals, low stock, top sellers and recent sales. The site runs independently from the authenticated application and uses fictional data for its previews.

## Run locally

Use a Node.js version accepted by `package.json`. Node 24 LTS (24.15.0 or later in the 24.x series) is recommended. npm is included with Node. Run the following commands in `landing-page/`.

```shell
npm ci
npm run dev
```

Vite serves the development site at [http://localhost:5174](http://localhost:5174). The development port is separate from the store application.

## Build and verify

```shell
npm run lint
npm test
npm run build
npm audit
npm run verify:browser
npm run preview -- --host 127.0.0.1
```

The production files are in `dist/`. The local production preview defaults to [http://127.0.0.1:4174](http://127.0.0.1:4174). It serves the built files.

The browser check uses installed Google Chrome by default. Set `BROWSER_EXECUTABLE` to a Chromium executable to use a different installation. It serves `dist/` from a temporary loopback HTTP server under `/scrum-55/` and checks six viewport widths, keyboard and section navigation, reduced motion, metadata and asset responses, browser errors, and automated accessibility rules. It writes screenshots to the ignored `reports/` directory. The authenticated application services can stay stopped throughout. Use Chrome DevTools Lighthouse for a separate production performance check when available.

## Update content and assets

- Edit `src/content.ts` for navigation labels, capabilities, and workflow steps.
- The screenshots in `src/screens/` show the original React frontend from commit `39c3dfb` with fictional API responses in an isolated browser. They were captured at 1440 CSS pixels wide (2160 image pixels) on `/products`, `/pos`, `/inventory/stock-in` and `/dashboard`. The Dashboard uses This Week, May 11–17, 2026. Its sales trend, payment breakdown and product rankings use the same fictional transactions. The Returns Summary panel reflects the application’s own availability notice.
- Use only fictional data when refreshing the screenshots. Update the matching alt text, dimensions and captions in `src/components/ProductPreviews.tsx`.
- Edit `src/App.tsx` for section headings and overview copy, and `src/index.css` for layout, design tokens, and reduced-motion behavior.
- Edit `index.html` for search and sharing metadata. The favicon and share image live in `public/`. When you replace the share image, keep it at 1200 × 630 or update its metadata and browser assertions.
- Check the GitHub application branch and Jira before presenting a planned feature as available.

## SCRUM-56 handoff for Adam

1. Choose the public HTTPS domain and, if applicable, the subdirectory. Set an absolute canonical URL and `og:url` in `index.html`, then set `og:image` to the absolute HTTPS URL of the share image. During local development the image uses a relative path so it can be verified without a public domain. Social crawlers can require an absolute URL.
2. From `landing-page/`, run `npm ci`, `npm run build`, and `npm run verify:browser`. Build using the Node version supported by the lockfile and the package's engine range.
3. Publish the **contents of `landing-page/dist/`**. Serve `index.html` as the directory index and preserve Vite's generated `assets/` directory. Use standard MIME types for JavaScript, CSS, images, and WOFF2 fonts. Relative Vite asset URLs support root and subdirectory hosting. Section links use fragments and work with standard static hosting.
4. Verify the deployed root, favicon, share image, and script, CSS, and font requests over HTTPS. Check a desktop and mobile width and run a social link preview against the public URL. Deploy later updates from a new complete build so the HTML and its hashed asset references stay in sync.

The hosting artifact is the landing page's `dist/` directory. Its runtime uses static files and has no API, application credentials, or database settings.
