import { Store } from 'lucide-react'

export default function Brand() {
  return (
    <a className="brand" href="#top" aria-label="Store Management home">
      <span className="brand-mark"><Store size={22} aria-hidden="true" /></span>
      <span>Store<span className="brand-second"> Management</span></span>
    </a>
  )
}
