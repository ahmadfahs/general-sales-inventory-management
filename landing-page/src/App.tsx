import { useEffect, useRef } from 'react'
import {
  ArrowDown, ArrowRight, ArrowUpRight, Boxes, ChartNoAxesCombined, ClipboardList,
  PackageCheck, ShoppingCart, Store,
} from 'lucide-react'
import Brand from './components/Brand'
import { CatalogPreview, CheckoutPreview, MovementPreview } from './components/ProductPreviews'
import SiteHeader from './components/SiteHeader'
import { featureGroups, navigation, workflow } from './content'

const featureIcons = { catalog: Boxes, inventory: PackageCheck, sales: ShoppingCart }
const workflowIcons = [Boxes, PackageCheck, ShoppingCart, ClipboardList]

export default function App() {
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return

    // Animate each section on its first entry. The default styling keeps content visible.
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('entered')
          observer.unobserve(entry.target)
        }
      }
    }, { threshold: 0.1 })

    mainRef.current?.querySelectorAll('[data-reveal]').forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  return (
    <div id="top">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <SiteHeader />
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap hero-inner">
            <div className="hero-copy">
              <p className="eyebrow"><Store size={16} aria-hidden="true" /> Sales &amp; inventory software</p>
              <h1 id="hero-title">Know your stock.<br /><span>Keep sales moving.</span></h1>
              <p className="hero-description">Organize your catalog, track inventory, and complete sales in one connected workspace for store owners and employees.</p>
              <div className="hero-actions">
                <a href="#features" className="button button-primary">Explore features <ArrowRight size={19} aria-hidden="true" /></a>
                <a href="#preview" className="button button-link">See product previews <ArrowDown size={15} aria-hidden="true" /></a>
              </div>
            </div>
            <CatalogPreview />
          </div>
        </section>

        <section className="overview" aria-labelledby="overview-title">
          <div className="wrap overview-inner">
            <div className="overview-heading">
              <span className="overview-mark"><Store size={26} aria-hidden="true" /></span>
              <h2 id="overview-title">From the stockroom<br className="overview-break" /> to the register</h2>
            </div>
            <p>Employees can receive stock, look up products, and record sales. Store owners can review what sold and trace how inventory changed throughout the day.</p>
          </div>
        </section>

        <section className="features wrap section-spacing" id="features" tabIndex={-1} aria-labelledby="features-title" data-reveal>
          <div className="section-intro">
            <p className="eyebrow">Features</p>
            <h2 id="features-title">Built for the everyday work of retail.</h2>
            <p>Keep the catalog, stock, and sales records together as you work through the day.</p>
          </div>
          <div className="feature-list">
            {featureGroups.map(({ id, title, features }) => {
              const Icon = featureIcons[id]
              return (
                <div className="feature-row" key={id}>
                  <div className="feature-row-heading"><span><Icon size={21} aria-hidden="true" /></span><h3>{title}</h3></div>
                  {features.map((feature) => (
                    <div className="feature-detail" key={feature.title}><h4>{feature.title}</h4><p>{feature.detail}</p></div>
                  ))}
                </div>
              )
            })}
            <div className="planned-row">
              <span className="planned-icon"><ChartNoAxesCombined size={20} aria-hidden="true" /></span>
              <div><h3>Dashboard and business summaries <span>Planned</span></h3><p>A combined view of sales and inventory activity is planned for a future release.</p></div>
            </div>
          </div>
        </section>

        <section className="workflow" id="workflow" tabIndex={-1} aria-labelledby="workflow-title">
          <div className="wrap workflow-inner" data-reveal>
            <div className="workflow-intro">
              <p className="eyebrow">How it works</p>
              <h2 id="workflow-title">A day in your store.</h2>
              <p>Follow the same product from the shelf to the receipt.</p>
            </div>
            <ol className="workflow-steps">
              {workflow.map(({ title, detail }, index) => {
                const Icon = workflowIcons[index]
                return (
                  <li key={title}>
                    <div className="step-marker"><Icon size={23} aria-hidden="true" /></div>
                    <h3>{title}</h3><p>{detail}</p>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>

        <section className="previews wrap section-spacing" id="preview" tabIndex={-1} aria-labelledby="preview-title" data-reveal>
          <div className="section-intro">
            <p className="eyebrow">Product preview</p>
            <h2 id="preview-title">See a sale and the stock it moves.</h2>
            <p>These static previews follow a fictional store sale from checkout to inventory history.</p>
          </div>
          <div className="preview-grid"><CheckoutPreview /><MovementPreview /></div>
        </section>
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-main">
            <div><Brand /><p>The General Sales &amp; Inventory Management System for retail stores.</p></div>
            <nav aria-label="Footer navigation">{navigation.map(({ label, href }) => <a key={href} href={href}>{label}</a>)}</nav>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} General Sales &amp; Inventory Management System</span>
            <a href="#top">Back to top <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
        </div>
      </footer>
    </div>
  )
}
