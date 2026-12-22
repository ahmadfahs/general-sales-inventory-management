import { useRef, useState } from 'react'
import { Expand, X, ZoomIn, ZoomOut } from 'lucide-react'
import catalog from '../screens/catalog.png'
import pos from '../screens/pos.png'
import inventory from '../screens/inventory.png'
import dashboard from '../screens/dashboard.png'

const screens = {
  catalog: {
    src: catalog,
    height: 1440,
    title: 'Product catalog',
    alt: 'Products screen showing a searchable list of eight products, prices, categories and stock levels.',
  },
  pos: {
    src: pos,
    height: 1730,
    title: 'Point of sale (POS)',
    alt: 'POS product grid beside a cart with two bottles and a desk lamp. Card is selected for the $96.00 estimated total.',
  },
  inventory: {
    src: inventory,
    height: 1440,
    title: 'Inventory management',
    alt: 'Receive stock screen with 12 new wall clocks entered and four currently in stock.',
  },
  dashboard: {
    src: dashboard,
    height: 1980,
    title: 'Dashboard',
    alt: 'Dashboard & Reports for the selected week, showing gross sales, a sales trend, payment methods, top sellers, low-stock products and recent sales.',
  },
}

type Screen = keyof typeof screens

// Only static captures are served. The screenshot viewer never connects to the store.
function Screenshot({ screen }: { screen: Screen }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [zoomed, setZoomed] = useState(false)
  const { src, title, alt, height } = screens[screen]

  return (
    <>
      <button type="button" className={`capture capture-${screen}`} aria-haspopup="dialog"
        aria-label={`Enlarge ${title} screenshot`} onClick={() => dialog.current?.showModal()}>
        <img src={src} alt={alt} width={2160} height={height}
          loading={screen === 'catalog' ? 'eager' : 'lazy'} />
        <span className="capture-expand"><Expand aria-hidden="true" size={16} /></span>
      </button>
      <dialog className="screen-dialog" ref={dialog} aria-label={title} onClose={() => setZoomed(false)}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
        <div className="screen-toolbar">
          <strong>{title}</strong>
          <button type="button" aria-label={zoomed ? 'Fit screenshot' : 'Zoom in'} onClick={() => setZoomed(!zoomed)}>
            {zoomed ? <ZoomOut aria-hidden="true" /> : <ZoomIn aria-hidden="true" />}
          </button>
          <button type="button" aria-label="Close screenshot" onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button>
        </div>
        <div className="screen-scroll" role="region" aria-label="Screenshot" tabIndex={0}>
          <img src={src} alt={alt} className={zoomed ? 'zoomed' : ''} loading="lazy" />
        </div>
      </dialog>
    </>
  )
}

export function CatalogPreview() {
  return (
    <figure className="catalog-figure">
      <Screenshot screen="catalog" />
      <figcaption><span className="caption-line" />Product catalog <span aria-hidden="true">·</span> Fictional store data</figcaption>
    </figure>
  )
}

const features = [
  { screen: 'pos', description: 'Find products, adjust quantities in the cart and choose a payment method. Each completed sale updates stock automatically.' },
  { screen: 'inventory', description: 'Check how many units are on hand, record a delivery and see which products are running low.' },
  { screen: 'dashboard', description: 'Track gross sales over a selected date range. See payment methods, top-selling products, low-stock items and recent transactions.' },
] as const

export function FeatureGallery() {
  return (
    <>
      <div className="preview-grid">
        {features.map(({ screen, description }) => (
          <figure key={screen}>
            <Screenshot screen={screen} />
            <figcaption>
              <h3>{screens[screen].title}</h3>
              <p>{description}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="preview-note">Screenshots from the store app use fictional products and account details.</p>
    </>
  )
}
