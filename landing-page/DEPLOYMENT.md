# Landing page deployment

This deployment publishes the informational landing page from `landing-page/` as a Render Static Site. It does not deploy the authenticated store application or backend.

## Steps completed

1. **Run the page locally** — Use Node.js `v24.21.0`, run `npm run dev` from `landing-page/`, and open the local URL to confirm the page loads.
2. **Install dependencies and build** — From `landing-page/`, run `npm ci`, then `npm run build`. Both completed successfully; npm reported 0 vulnerabilities.
3. **Create a Render Static Site** — Connect the public repository `ahmadfahs/general-sales-inventory-management` and select branch `main`.
4. **Configure the build** — Set:
   - Name: `Sales-Management-System`
   - Root Directory: `landing-page/`
   - Build Command: `npm ci && npm run build`
   - Publish Directory: `dist` (relative to the root directory)
5. **Leave environment variables empty** — The landing page needs no backend configuration, credentials, or secrets.
6. **Deploy and check public resources** — Click **Deploy Static Site**. Render reported the site as live at <https://sales-management-system-8hnz.onrender.com/>. The public page returned HTTP 200; its production JavaScript, CSS, favicon, and social share image each returned HTTP 200.
7. **Confirm static-only scope** — The landing page source uses fragment navigation and local screenshots; source inspection found no API calls, login routes, forms, or demo links.
8. **Check responsive layout** — Confirmed that the live page was checked at desktop and mobile sizes.
9. **Update sharing metadata and redeploy** — Set absolute canonical, `og:url`, and `og:image` values for the public site. Because the service uses Render's Public Git Repository connection, deploy updates manually from **Deploys → Manual Deploy → Deploy latest commit**. The updated page returned HTTP 200 with the expected metadata, and the absolute share image URL returned HTTP 200 (`image/png`).
