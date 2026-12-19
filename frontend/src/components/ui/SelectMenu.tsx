import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'

export interface SelectMenuOption {
  value: string
  label: string
  description?: string
}

interface SelectMenuProps {
  id?: string
  name?: string
  label: string
  value: string
  options: SelectMenuOption[]
  onChange: (value: string) => void
  placeholder?: string
  searchable?: boolean
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  describedBy?: string
  className?: string
  triggerClassName?: string
}

/** A shared, searchable dropdown with consistent menu, focus, and selection styling. */
export default function SelectMenu({
  id,
  name,
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  searchable = false,
  disabled = false,
  required = false,
  invalid = false,
  describedBy,
  className = '',
  triggerClassName = '',
}: SelectMenuProps) {
  const generatedId = useId()
  const controlId = id ?? generatedId
  const menuId = `${controlId}-options`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const initialActiveIndexRef = useRef(0)
  const optionRefs = useRef<Array<HTMLDivElement | null>>([])
  const selectedOption = options.find((option) => option.value === value)
  const visibleOptions = options.filter((option) => `${option.label} ${option.description ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))

  useEffect(() => {
    if (!open) return
    function closeOnOutsideClick(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    if (searchable) searchRef.current?.focus()
    else optionRefs.current[initialActiveIndexRef.current]?.focus()
  }, [open, searchable])

  function showMenu() {
    const selectedIndex = options.findIndex((option) => option.value === value)
    initialActiveIndexRef.current = selectedIndex >= 0 ? selectedIndex : 0
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setQuery('')
    setOpen(true)
  }

  function choose(valueToChoose: string) {
    onChange(valueToChoose)
    setOpen(false)
    setQuery('')
    triggerRef.current?.focus()
  }

  function moveActive(index: number) {
    const next = (index + visibleOptions.length) % visibleOptions.length
    setActiveIndex(next)
    optionRefs.current[next]?.focus()
  }

  return (
    <div ref={rootRef} className={'select-menu relative ' + className}>
      {name && <input type="hidden" name={name} value={value} disabled={disabled} />}
      <button
        ref={triggerRef}
        id={controlId}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => open ? setOpen(false) : showMenu()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            if (!open) showMenu()
          }
        }}
        className={'select-menu-trigger flex h-11 w-full items-center justify-between rounded-xl border border-line bg-white pl-3 pr-4 text-left text-sm font-normal text-ink transition hover:border-blue-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 ' + triggerClassName}
      >
        <span className={'min-w-0 truncate ' + (!selectedOption ? 'text-muted' : '')}>{selectedOption?.label ?? placeholder}</span>
        <ChevronDown aria-hidden="true" className={'ml-3 mr-0.5 h-4 w-4 shrink-0 text-muted transition-transform ' + (open ? 'rotate-180' : '')} />
      </button>
      {open && <div className="select-menu-popover absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-xl shadow-slate-900/10">
        {searchable && <div className="border-b border-line p-2.5"><div className="flex h-9 items-center gap-2 rounded-lg border border-line bg-slate-50 px-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"><Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" /><input ref={searchRef} type="search" autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0) }} onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && visibleOptions.length) { event.preventDefault(); moveActive(0) }
        }} placeholder="Search..." aria-label={`Search ${label.toLocaleLowerCase()}`} className="select-menu-search min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" /></div></div>}
        <div id={menuId} role="listbox" aria-label={label} className="max-h-60 overflow-y-auto p-1.5">
          {visibleOptions.map((option, index) => {
            const selected = option.value === value
            return <div
              key={option.value}
              ref={(element) => { optionRefs.current[index] = element }}
              role="option"
              aria-selected={selected}
              tabIndex={activeIndex === index ? 0 : -1}
              onClick={() => choose(option.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(option.value) }
                if (event.key === 'ArrowDown') { event.preventDefault(); moveActive(index + 1) }
                if (event.key === 'ArrowUp') { event.preventDefault(); moveActive(index - 1) }
                if (event.key === 'Home') { event.preventDefault(); moveActive(0) }
                if (event.key === 'End') { event.preventDefault(); moveActive(visibleOptions.length - 1) }
              }}
              className={'select-menu-option flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-primary ' + (selected ? 'bg-blue-50 text-primary' : 'text-ink hover:bg-slate-50') + (activeIndex === index ? ' outline outline-1 outline-blue-200' : '')}
            >
              <span className="min-w-0"><span className={'block truncate text-sm ' + (selected ? 'font-semibold' : 'font-medium')}>{option.label}</span>{option.description && <span className="mt-0.5 block truncate text-xs text-muted">{option.description}</span>}</span>
              {selected && <Check className="ml-3 h-4 w-4 shrink-0" aria-hidden="true" />}
            </div>
          })}
          {visibleOptions.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No options found.</p>}
        </div>
        <div className="border-t border-line bg-slate-50/70 px-3 py-2 text-xs text-muted">{visibleOptions.length} {visibleOptions.length === 1 ? 'option' : 'options'}</div>
      </div>}
    </div>
  )
}
