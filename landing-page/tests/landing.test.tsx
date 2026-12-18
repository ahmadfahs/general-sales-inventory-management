import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import SiteHeader from '../src/components/SiteHeader'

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

  it('places a descriptive caption under each of the three preview images', () => {
    render(<App />)
    const gallery = screen.getByRole('region', { name: 'A closer look at your store.' })
    const figures = within(gallery).getAllByRole('figure')
    const titles = ['Point of sale (POS)', 'Inventory management', 'DashboardUnfinished']
    expect(figures).toHaveLength(titles.length)
    figures.forEach((figure, index) => {
      const image = within(figure).getByRole('img', { name: /.+/ })
      const caption = figure.querySelector('figcaption')
      expect(image.tagName).toBe('IMG')
      expect(image.closest('button')?.getAttribute('aria-haspopup')).toBe('dialog')
      expect(image.compareDocumentPosition(caption!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(caption?.querySelector('h3')?.textContent).toBe(titles[index])
      expect(caption?.querySelector('p')?.textContent?.trim()).toBeTruthy()
    })
  })

  it('labels the combined Dashboard as unfinished and shows a current catalog preview', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: /Dashboard and business summaries Unfinished/i })).toBeTruthy()
    expect(screen.getByRole('img', { name: /products screen/i })).toBeTruthy()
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


describe('store screenshots', () => {
  it('uses a different local image for each screen', () => {
    const { container } = render(<App />)
    const images = [...container.querySelectorAll<HTMLImageElement>('.capture img')]
    expect(images).toHaveLength(4)
    expect(new Set(images.map(image => image.src)).size).toBe(4)
    for (const image of images) expect(image.getAttribute('src')).toMatch(/\.png$/)
  })

  it('identifies the original Dashboard placeholder in the screenshot and viewer', () => {
    render(<App />)
    const button = screen.getByRole('button', { name: /enlarge Dashboard .*unfinished/i })
    expect(within(button).getByRole('img').getAttribute('alt')).toMatch(/temporary placeholder/i)
    expect(button.nextElementSibling?.getAttribute('aria-label')).toBe('Dashboard (unfinished)')
  })
})
