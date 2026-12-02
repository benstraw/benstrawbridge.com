import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseURL = process.env.INTEGRATION_URL || 'http://127.0.0.1:8878'
const production = new URL(baseURL).hostname === 'www.benstrawbridge.com'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL })
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 320, height: 800 } })
  const requests = new Set()
  page.on('request', req => requests.add(req.url()))
  // Keep third-party image availability independent of interaction tests.
  await page.route(/https:\/\/(i\.scdn\.co|[^/]*tile\.openstreetmap\.org)\//, route =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6plkAAAAASUVORK5CYII=', 'base64') }))
  async function visit(path) {
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200, path)
    await page.evaluate(() => document.fonts.ready)
    return response
  }
  const home = await visit('/')
  assert.match(home.headers()['content-security-policy'] || '', /frame-ancestors 'none'/)
  assert.equal(home.headers()['x-robots-tag']?.includes('noindex') || false, !production)
  assert.doesNotMatch(await page.locator('meta[http-equiv="Content-Security-Policy" i]').getAttribute('content'), /frame-ancestors/)
  assert.equal(await page.locator('script[src*="posthog"]').count() > 0, production)
  await page.locator('picture.header-artwork img[srcset]').waitFor()
  const pager = page.locator('.pagination a[href]')
  assert(await pager.count() > 0)
  for (const link of await pager.all()) {
    const box = await link.boundingBox()
    assert(box.width >= 24 && box.height >= 24, 'Pagination tap target')
  }
  assert(![...requests].some(url => /fonts\.(gstatic|googleapis)|\/js\/leaflet/i.test(url)))

  for (const genre of ['kayōkyoku', 'musique-concrète']) {
    await visit('/listening/genres/' + genre + '/')
    const image = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'), baseURL)
    assert.equal(decodeURIComponent(image.pathname), '/images/og/generated/listening/genres/' + genre + '.jpg')
    const response = await page.request.get(image.pathname)
    assert.equal(response.status(), 200)
    assert.equal((await response.body()).readUInt16BE(), 0xffd8)
  }
  for (const route of ['/tags/', '/listening/genres/']) {
    await visit(route)
    const width = () => page.evaluate(() => document.documentElement.scrollWidth)
    assert.equal(await width(), 320, route)
    await page.getByRole('button', { name: 'Most used' }).click()
    await page.locator('.tagcloud[data-sort=count]').waitFor()
    assert.equal(await width(), 320, route)
  }
  for (const path of ['/listening/', '/listening/weekly/']) {
    await visit(path)
    const cards = page.locator('.weekly-card')
    assert(await cards.count() >= 2)
    for (const width of [320, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 })
      const first = await cards.nth(0).boundingBox()
      const second = await cards.nth(1).boundingBox()
      assert.equal(first.y === second.y, width >= 768, path + ' at ' + width)
      for (const card of await cards.all()) {
        const fits = await card.evaluate(el => {
          const box = el.getBoundingClientRect()
          return [...el.querySelectorAll('.weekly-summary, .tabular-nums span')].every(node => {
            const rect = node.getBoundingClientRect()
            return !rect.height || (rect.bottom <= box.bottom && rect.right <= box.right + 1 && node.scrollWidth <= node.clientWidth + 1)
          })
        })
        // The title's heading level varies (card-weekly.html), so find it by
        // class, and only when the card fails: an assert message is built
        // even when the assert passes.
        if (!fits) assert.fail('Clipped text in ' + await card.locator('.weekly-title').innerText())
      }
    }
  }
  requests.clear()
  await visit('/listening/weekly/2026-w47/')
  const hidden = page.locator('#more-artists')
  const portraits = await hidden.locator('img').evaluateAll(imgs => imgs.map(img => img.dataset.src))
  assert(portraits.length > 0 && portraits.every(url => url && !requests.has(url)))
  assert.equal(await hidden.locator('img[src]').count(), 0)
  assert(await hidden.locator('a[href]').count() >= portraits.length)
  for (const id of ['more-artists', 'more-tracks']) {
    const button = page.locator('[aria-controls="' + id + '"]')
    await button.click()
    await page.locator('#' + id).waitFor({ state: 'visible' })
    assert.equal(await button.getAttribute('aria-expanded'), 'true')
    if (id === 'more-artists') {
      await hidden.locator('img').first().scrollIntoViewIfNeeded()
      await page.waitForFunction(() => document.querySelector('#more-artists img').complete && document.querySelector('#more-artists img').naturalWidth > 0)
    }
    await button.click()
    await page.locator('#' + id).waitFor({ state: 'hidden' })
    assert.equal(await button.getAttribute('aria-expanded'), 'false')
  }
  await visit('/posts/tag-cloud/')
  const links = page.locator('a.resp-sharing-button__link')
  assert(await links.count() > 0)
  for (const link of await links.all()) assert((await link.getAttribute('aria-label'))?.trim())
  // Current summaries end before their map. Exercise a paginated summary
  // with a map using the same rendered markup and the listing's own scripts.
  const articleMapPath = '/posts/adding-leaflet-to-ryder-theme/'
  await visit(articleMapPath)
  const markup = await page.locator('[data-leaflet-map]').first().evaluate(el => {
    const map = document.createElement('div')
    for (const attr of el.attributes) if (attr.name.startsWith('data-')) map.setAttribute(attr.name, attr.value)
    map.style.height = '240px'
    return map.outerHTML
  })
  const listing = '/page/2/'
  await page.route('**' + listing, async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace('</main>', markup + '</main>') })
  })
  await visit(listing)
  await page.locator('[data-leaflet-map].leaflet-container').first().waitFor()
  await page.unroute('**' + listing)
  await page.setViewportSize({ width: 390, height: 650 })
  for (const path of [articleMapPath, '/trails/bluff-creek-trail/']) {
    requests.clear()
    await visit(path)
    if (path.startsWith('/trails/')) {
      const container = page.locator('#tour-map')
      if ((await container.boundingBox()).y > 770) {
        assert(![...requests].some(url => /\/js\/leaflet[.-]/.test(url)), 'Offscreen map requested Leaflet')
      }
      await container.scrollIntoViewIfNeeded()
    }
    const map = page.locator('.leaflet-container').first()
    await map.waitFor()
    const zoom = map.locator('.leaflet-control-zoom-in')
    await zoom.click()
    await page.waitForFunction(() => !!document.querySelector('.leaflet-tile-pane img'))
  }
  const bike = await visit('/trails/ballona-creek-bike-path/')
  const trip = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse).find(item => item['@type'] === 'TouristTrip')
  assert(trip && !JSON.stringify(trip.touristType || []).includes('Dog owners'), bike.url())
  for (const path of ['/categories/catalog/', '/link-builder/']) assert.equal((await page.request.get(path)).status(), 404)
  const redirects = await readFile(new URL('../static/_redirects', import.meta.url), 'utf8')
  for (const line of redirects.split('\n').filter(line => /^\/(projects\/hiking|trails)\//.test(line))) {
    const [from, to] = line.split(/\s+/)
    const redirect = await page.request.get(from, { maxRedirects: 0 })
    assert.equal(redirect.status(), 301, from)
    assert.equal(new URL(redirect.headers().location, baseURL).pathname, to)
    assert.equal((await page.request.get(to, { maxRedirects: 0 })).status(), 200)
  }
  console.log('Passed OG images, preview/production headers, taxonomy, weekly cards, disclosures, share links, maps, trail schema, redirects and retired URLs.')
} finally {
  await browser.close()
}
