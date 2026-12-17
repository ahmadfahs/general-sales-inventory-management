import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import SiteHeader from '../src/components/SiteHeader'
import { previewMovements, previewProducts, previewSale, saleTotalCents } from '../src/previewData'

afterEach(cleanup)

describe('public landing page', () => {
  it('introduces the site and links every section without collecting public data', () => {
    const { container } = render(<App />)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Know your stock.*Keep sales moving/)
    expect(container.querySelector('form, input, iframe')).toBeNull()

    for (const link of screen.getAllByRole('link')) {
      const href = link.getAttribute('href')
      expect(href).toMatch(/^#[\w-]+$/)
      expect(document.getElementById(href!.slice(1))).not.toBeNull()
    }
  })

  it('labels the combined Dashboard as planned and shows a current catalog preview', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: /Dashboard and business summaries Planned/i })).toBeTruthy()
    expect(screen.getByRole('table', { name: /sample product catalog/i })).toBeTruthy()
    expect(screen.getByText(/Fictional store data/)).toBeTruthy()
  })
})

describe('mobile navigation disclosure', () => {
  it('opens and closes the mobile links with the toggle', () => {
    render(<SiteHeader />)
    const toggle = screen.getByRole('button', { name: 'Open navigation' })

    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('navigation', { name: 'Mobile navigation' })).toBeTruthy()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('returns keyboard focus to the toggle when Escape dismisses the menu', () => {
    render(<SiteHeader />)
    const toggle = screen.getByRole('button', { name: 'Open navigation' })
    fireEvent.click(toggle)
    const menu = screen.getByRole('navigation', { name: 'Mobile navigation' })
    const link = within(menu).getByRole('link', { name: 'Features' })
    link.focus()

    fireEvent.keyDown(link, { key: 'Escape' })

    expect(document.activeElement).toBe(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('closes when a mobile section link is selected', () => {
    render(<SiteHeader />)
    const toggle = screen.getByRole('button', { name: 'Open navigation' })
    fireEvent.click(toggle)
    const menu = screen.getByRole('navigation', { name: 'Mobile navigation' })
    const sectionLink = within(menu).getByRole('link', { name: 'How it works' })

    expect(sectionLink.getAttribute('href')).toBe('#workflow')
    fireEvent.click(sectionLink)
    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull()
  })
})

describe('fictional preview data', () => {
  it('shows the sum of the checkout lines as the transaction total', () => {
    render(<App />)

    expect(saleTotalCents).toBe(11400)
    expect(screen.getByText('$114.00')).toBeTruthy()
    expect(screen.getByText('· 4 items')).toBeTruthy()
  })

  it('uses the sale quantities in inventory and preserves non-negative stock', () => {
    const saleMovements = previewMovements.filter(({ label }) => label === 'Sale')

    expect(saleMovements).toHaveLength(previewSale.lines.length)
    for (const { product, quantity } of previewSale.lines) {
      const movement = saleMovements.find((item) => item.product.sku === product.sku)
      expect(movement).toMatchObject({ change: -quantity, time: previewSale.time })
    }
    for (const product of previewProducts) {
      const movements = previewMovements.filter((item) => item.product.sku === product.sku)
      let nextQuantity = product.stock
      for (const { before, after, change } of movements) {
        expect(after).toBe(nextQuantity)
        expect(before + change).toBe(after)
        expect(before).toBeGreaterThanOrEqual(0)
        nextQuantity = before
      }
    }
  })
})
