import {
  ArrowDownLeft, ArrowUpRight, Barcode, Boxes, Check, Clock3, CreditCard, Ellipsis,
  Grid2X2, LampDesk, Notebook, Package, Plus, ReceiptText, Search, ShoppingBag,
  ShoppingCart, Store, Tag, Wine,
} from 'lucide-react'
import { formatMoney, previewMovements, previewProducts, previewSale, saleTotalCents } from '../previewData'
import type { PreviewProduct } from '../previewData'

const productIcons = {
  lamp: LampDesk,
  bottle: Wine,
  tote: ShoppingBag,
  clock: Clock3,
  notebook: Notebook,
}

const previewNavigation = [
  { label: 'Products', Icon: Boxes },
  { label: 'Categories', Icon: Tag },
  { label: 'Inventory', Icon: Package },
  { label: 'Point of sale', Icon: ShoppingCart },
  { label: 'Sales history', Icon: ReceiptText },
]

function ProductThumbnail({ illustration }: Pick<PreviewProduct, 'illustration'>) {
  const Icon = productIcons[illustration]
  return <span className={`product-thumbnail product-${illustration}`}><Icon aria-hidden="true" /></span>
}

function StockStatus({ stock, minimumStock }: PreviewProduct) {
  const tone = stock === 0 ? 'out' : stock <= minimumStock ? 'low' : 'in'
  const label = { out: 'Out of stock', low: 'Low stock', in: 'In stock' }[tone]
  return <span className={`stock-status status-${tone}`}><span aria-hidden="true" />{label}</span>
}

/** The mock screens use text and tables so the fictional data stays readable when zoomed. */
export function CatalogPreview() {
  return (
    <figure className="catalog-figure">
      <div className="catalog-window">
        <div className="window-bar">
          <div className="window-leds" aria-hidden="true"><i /><i /><i /></div>
          <span>Cedar &amp; Row / Products</span>
          <Grid2X2 size={13} aria-hidden="true" />
        </div>
        <div className="mock-app">
          <div className="mock-sidebar" aria-hidden="true">
            <div className="mock-store"><span><Store size={14} /></span><b>Cedar &amp; Row</b></div>
            <ul>
              {previewNavigation.map(({ label, Icon }) => (
                <li key={label} className={label === 'Products' ? 'mock-active' : ''}><Icon size={14} /><span>{label}</span></li>
              ))}
            </ul>
          </div>
          <div className="mock-catalog-main">
            <div className="mock-topline">
              <div><h2>Products</h2><p>Manage your store catalog.</p></div>
              <span className="mock-button" aria-hidden="true"><Plus size={13} /> Add product</span>
            </div>
            <div className="mock-search" aria-hidden="true"><Search size={14} /><span>Search name, SKU, or barcode</span><Barcode size={15} /></div>
            <div className="mock-table-frame">
              <table className="mock-table">
                <caption className="sr-only">Sample product catalog for the fictional Cedar &amp; Row store</caption>
                <thead>
                  <tr><th scope="col">Product</th><th scope="col" className="mock-category">Category</th><th scope="col">Price</th><th scope="col">Stock</th><th scope="col" className="mock-status">Status</th></tr>
                </thead>
                <tbody>
                  {previewProducts.map((product) => (
                    <tr key={product.sku}>
                      <th scope="row">
                        <div className="mock-product"><ProductThumbnail illustration={product.illustration} /><div><strong>{product.name}</strong><small>{product.sku}</small></div></div>
                      </th>
                      <td className="mock-category">{product.category}</td>
                      <td>{formatMoney(product.priceCents)}</td>
                      <td><span className={product.stock <= product.minimumStock ? 'stock-attention' : ''}>{product.stock}</span></td>
                      <td className="mock-status"><StockStatus {...product} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mock-table-footer"><span>{previewProducts.length} products</span><span>Sample catalog</span></div>
            </div>
          </div>
        </div>
      </div>
      <figcaption><span className="caption-line" /> Product catalog preview <span aria-hidden="true">·</span> Fictional store data</figcaption>
    </figure>
  )
}

export function CheckoutPreview() {
  const totalUnits = previewSale.lines.reduce((total, item) => total + item.quantity, 0)

  return (
    <figure className="detail-preview">
      <div className="detail-caption">
        <span className="detail-icon"><ShoppingCart size={21} aria-hidden="true" /></span>
        <div><h3>Point of sale</h3><p>Review the items and payment recorded at checkout.</p></div>
      </div>
      <div className="detail-screen">
        <div className="detail-screen-top">
          <div><span className="detail-kicker">{previewSale.reference}</span><h4>Sale complete</h4></div>
          <span className="paid-badge"><Check size={12} aria-hidden="true" /> Paid</span>
        </div>
        <ul className="receipt-items" aria-label="Sample sale items">
          {previewSale.lines.map(({ product, quantity }) => (
            <li key={product.sku}>
              <ProductThumbnail illustration={product.illustration} />
              <div><strong>{product.name}</strong><small>{quantity} × {formatMoney(product.priceCents)}</small></div>
              <b>{formatMoney(product.priceCents * quantity)}</b>
            </li>
          ))}
        </ul>
        <div className="receipt-total"><span>Total <small>· {totalUnits} items</small></span><strong>{formatMoney(saleTotalCents)}</strong></div>
        <div className="receipt-payment"><span><CreditCard size={15} aria-hidden="true" /> {previewSale.payment} payment</span><span>{previewSale.time}</span></div>
      </div>
      <figcaption className="sr-only">Static checkout preview using fictional line items and a fictional card payment.</figcaption>
    </figure>
  )
}

export function MovementPreview() {
  // Keep the public preview compact. The fixture includes all movements from the sample sale.
  const visibleMovements = previewMovements.slice(0, 3)

  return (
    <figure className="detail-preview">
      <div className="detail-caption">
        <span className="detail-icon"><Package size={21} aria-hidden="true" /></span>
        <div><h3>Stock movement history</h3><p>See what changed and how it affected stock.</p></div>
      </div>
      <div className="detail-screen">
        <div className="detail-screen-top">
          <div><span className="detail-kicker">Inventory</span><h4>Recent movements</h4></div>
          <span className="detail-more" aria-hidden="true"><Ellipsis size={19} /></span>
        </div>
        <ul className="movement-items" aria-label="Sample inventory movements">
          {visibleMovements.map(({ product, label, change, time, before, after }) => (
            <li key={`${time}-${product.sku}`}>
              <span className={`movement-icon ${change > 0 ? 'positive' : 'negative'}`}>
                {change > 0 ? <ArrowDownLeft size={17} aria-hidden="true" /> : <ArrowUpRight size={17} aria-hidden="true" />}
              </span>
              <div><strong>{product.name}</strong><small>{label} · {time}</small></div>
              <div className="movement-quantity">
                <strong className={change > 0 ? 'quantity-up' : ''}>{change > 0 ? '+' : '−'}{Math.abs(change)}</strong>
                <small><span className="sr-only">Stock from </span>{before} → {after}</small>
              </div>
            </li>
          ))}
        </ul>
        <div className="movement-footer"><span><Clock3 size={15} aria-hidden="true" /> Recent activity</span><span>Quantities before → after</span></div>
      </div>
      <figcaption className="sr-only">Static inventory movement preview with fictional quantities before and after each movement.</figcaption>
    </figure>
  )
}
