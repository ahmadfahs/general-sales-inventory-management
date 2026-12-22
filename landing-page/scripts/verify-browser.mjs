import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'

const widths = [320, 375, 768, 1024, 1440, 1920]
const base = '/scrum-55/'
const dist = new URL('../dist/', import.meta.url)
const reports = new URL('../reports/', import.meta.url)
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

// Test direct file serving at a subdirectory, with no API or SPA fallback.
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname
  if (!path.startsWith(base) || !/^[\w./-]+$/.test(path) || path.includes('..')) {
    response.writeHead(404).end()
    return
  }
  const filename = path.slice(base.length) || 'index.html'
  try {
    const contents = await readFile(new URL(filename, dist))
    response.writeHead(200, { 'Content-Type': mimeTypes[extname(filename)] || 'application/octet-stream' })
    response.end(contents)
  } catch {
    response.writeHead(404).end()
  }
})

/** Verify a production viewport with reduced motion so geometry and screenshots are deterministic. */
async function verifyViewport(browser, url, width) {
  const context = await browser.newContext({
    viewport: { width, height: width < 701 ? 850 : 950 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const failures = []
  const requests = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) failures.push(message.text())
  })
  page.on('response', (response) => {
    if (!response.ok()) failures.push(`${response.status()} ${response.url()}`)
  })
  page.on('requestfailed', (request) => failures.push(`Failed request: ${request.url()}`))
  page.on('request', (request) => requests.push(request.url()))

  try {
    const response = await page.goto(url, { waitUntil: 'networkidle' })
    assert.equal(response.status(), 200)
    assert.match(await page.title(), /Store Management/)
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1)
    assert.equal(await page.locator('form, input, iframe').count(), 0)
    assert.equal(await page.locator('meta[name="description"]').count(), 1)
    assert.equal(await page.locator('meta[property="og:title"]').count(), 1)

    const geometry = await page.evaluate(() => ({
      viewport: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      heroAnimation: getComputedStyle(document.querySelector('.hero-copy')).animationName,
      font: document.fonts.check('16px "Inter Variable"'),
      links: [...document.querySelectorAll('a[href]')].map((anchor) => anchor.getAttribute('href')),
    }))
    assert.equal(geometry.documentWidth, geometry.viewport, `Horizontal overflow at ${width}px`)
    assert.equal(geometry.scrollBehavior, 'auto')
    assert.equal(geometry.heroAnimation, 'none')
    assert.ok(geometry.font)
    for (const href of new Set(geometry.links)) {
      assert.match(href, /^#[\w-]+$/)
      assert.equal(await page.locator(href).count(), 1)
    }

    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Skip to content')
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main-content')

    if (width < 701) {
      const toggle = page.getByRole('button', { name: 'Open navigation' })
      await toggle.focus()
      await page.keyboard.press('Enter')
      const nav = page.getByRole('navigation', { name: 'Mobile navigation' })
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Features')
      await page.keyboard.press('Escape')
      assert.equal(await nav.count(), 0)
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
      assert.equal(await toggle.evaluate((element) => element === document.activeElement), true)
      await toggle.click()
      await nav.getByRole('link', { name: 'How it works' }).click()
      assert.equal(await nav.count(), 0)
      assert.equal(new URL(page.url()).hash, '#workflow')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'workflow')
    } else {
      const nav = page.getByRole('navigation', { name: 'Main navigation' })
      await nav.getByRole('link', { name: 'Product preview' }).click()
      assert.equal(new URL(page.url()).hash, '#preview')
    }

    const footer = page.getByRole('navigation', { name: 'Footer navigation' })
    for (const [label, id] of [['Features', 'features'], ['How it works', 'workflow'], ['Product preview', 'preview']]) {
      await footer.getByRole('link', { name: label }).click()
      assert.equal(new URL(page.url()).hash, `#${id}`)
      const target = await page.locator(`#${id}`).boundingBox()
      const header = await page.locator('.site-header').boundingBox()
      assert.ok(target.y >= header.height - 1, `Header covers #${id} at ${width}px`)
    }
    // Every thumbnail opens the same unaltered image, including the Dashboard report.
    const captures = page.locator('button.capture')
    assert.equal(await captures.count(), 4)
    for (const button of await captures.all()) {
      await button.scrollIntoViewIfNeeded()
      const image = button.locator('img')
      await image.evaluate(img => img.decode())
      const fits = await image.evaluate(img => {
        const rect = img.getBoundingClientRect()
        const caption = img.closest('figure').querySelector('figcaption').getBoundingClientRect()
        return img.naturalWidth === 2160 && rect.height > 0 && caption.top >= rect.bottom - 1 &&
          Math.abs(rect.height - rect.width * img.naturalHeight / img.naturalWidth) < 1
      })
      assert.ok(fits, `Screenshot distorted or caption overlaps at ${width}px`)
      await button.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog')
      await dialog.waitFor()
      assert.equal(await dialog.locator('img').getAttribute('src'), await image.getAttribute('src'))
      await dialog.getByRole('button', { name: 'Zoom in' }).click()
      assert.ok(await dialog.locator('.screen-scroll').evaluate(el => el.scrollWidth > el.clientWidth))
      await dialog.getByRole('button', { name: 'Fit screenshot' }).click()
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      assert.ok(await button.evaluate(el => document.activeElement === el))
      await button.click()
      await dialog.getByRole('button', { name: 'Close screenshot' }).click()
      await dialog.waitFor({ state: 'hidden' })
    }

    await page.getByRole('link', { name: 'Back to top' }).click()
    assert.equal(new URL(page.url()).hash, '#top')
    assert.equal(await page.evaluate(() => window.scrollY), 0)

    for (const selector of ['link[rel="icon"]', 'meta[property="og:image"]']) {
      const asset = page.locator(selector)
      const reference = await asset.getAttribute(selector.startsWith('link') ? 'href' : 'content')
      const assetResponse = await page.request.get(new URL(reference, url).href)
      assert.equal(assetResponse.status(), 200)
      assert.match(assetResponse.headers()['content-type'], /^image\//)
      if (selector.startsWith('meta')) {
        const dimensions = await assetResponse.body()
        assert.equal(dimensions.readUInt32BE(16), 1200)
        assert.equal(dimensions.readUInt32BE(20), 630)
      }
    }

    for (const request of requests) {
      assert.ok(request.startsWith(url), `Unexpected external request: ${request}`)
      assert.doesNotMatch(new URL(request).pathname, /\/(api|sanctum)(\/|$)/)
    }

    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'])
      .analyze()
    assert.deepEqual(accessibility.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })), [])

    if (width === 375 || width === 1440) {
      const label = width === 375 ? 'mobile' : 'desktop'
      await page.screenshot({ path: fileURLToPath(new URL(`${label}.png`, reports)), fullPage: true })
      await page.screenshot({ path: fileURLToPath(new URL(`${label}-hero.png`, reports)) })
    }
    assert.deepEqual(failures, [])
    console.log(`PASS ${width}px | layout, navigation, keyboard, assets, console, and axe`)
  } finally {
    await context.close()
  }
}

let browser
try {
  await mkdir(reports, { recursive: true })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  const url = `http://127.0.0.1:${port}${base}`
  const executablePath = process.env.BROWSER_EXECUTABLE
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })

  console.log(`Browser: Chromium ${browser.version()}`)
  assert.equal((await fetch(new URL('api/products', url))).status, 404)
  for (const width of widths) await verifyViewport(browser, url, width)

  const motionPage = await browser.newPage({ viewport: { width: 1440, height: 950 } })
  await motionPage.goto(url)
  assert.equal(await motionPage.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'smooth')
  await motionPage.locator('#workflow').scrollIntoViewIfNeeded()
  await motionPage.locator('#workflow .entered').waitFor({ state: 'visible' })
  await motionPage.close()
  console.log('PASS standard-motion scrolling and section entrance')
} finally {
  await browser?.close()
  server.close()
}
