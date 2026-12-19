import { useRef, useState } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { navigation } from '../content'
import Brand from './Brand'

/** A disclosure keeps mobile navigation in the page's normal keyboard order. */
export default function SiteHeader() {
  const [open, setOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)

  return (
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        setOpen(false)
        toggleRef.current?.focus()
      }
    }}>
      <div className="site-header-inner wrap">
        <Brand />
        <nav className="desktop-navigation" aria-label="Main navigation">
          {navigation.map(({ label, href }) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <a className="header-cta button" href="#features">Explore features <ArrowUpRight size={16} aria-hidden="true" /></a>
        <button
          ref={toggleRef}
          className="menu-toggle"
          type="button"
          aria-controls="mobile-navigation"
          aria-expanded={open}
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={23} aria-hidden="true" /> : <Menu size={23} aria-hidden="true" />}
        </button>
      </div>
      <nav id="mobile-navigation" hidden={!open} className="mobile-navigation wrap" aria-label="Mobile navigation">
        {navigation.map(({ label, href }) => (
          <a key={href} href={href} onClick={() => setOpen(false)}>{label}<ArrowUpRight size={17} aria-hidden="true" /></a>
        ))}
      </nav>
    </header>
  )
}
