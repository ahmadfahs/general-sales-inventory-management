import { useEffect, useState } from 'react'
import { CatalogApiError } from '../../services/catalogRequest.ts'
import { productsApi } from '../../services/products.ts'
import type { Product, ProductsApi } from '../../services/products.ts'

export type ProductSearchState =
  | { status: 'idle'; term: string }
  | { status: 'loading'; term: string }
  | { status: 'ready'; term: string; products: Product[] }
  | { status: 'error'; term: string; message: string }
  | { status: 'invalid'; term: string; message: string }

/** Trim search input and validate the limit accepted by Laravel's search contract. */
export function validateProductSearch(term: string): { term: string; error?: string } {
  const normalized = term.trim()
  if (normalized.length > 255) {
    return { term: normalized, error: 'Search must be 255 characters or fewer.' }
  }
  return { term: normalized }
}

/** Search through the existing product service, canceling each obsolete request. */
export function useProductSearch(
  api: Pick<ProductsApi, 'list'> = productsApi,
  onUnauthorized?: () => void,
) {
  const [input, setInput] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    term: string
    attempt: number
    status: 'ready' | 'error'
    products?: Product[]
    message?: string
  } | null>(null)
  const { term, error: validationError } = validateProductSearch(input)

  useEffect(() => {
    if (validationError || !term) return

    const controller = new AbortController()
    const { signal } = controller

    // A short delay avoids a request for every keystroke while preserving responsive search.
    const timeout = window.setTimeout(() => {
      api.list(signal, term).then((products) => {
        if (!signal.aborted) setResult({ status: 'ready', term, attempt, products })
      }).catch((cause: unknown) => {
        if (signal.aborted) return
        if (cause instanceof CatalogApiError && cause.status === 401) onUnauthorized?.()
        const message = cause instanceof CatalogApiError
          ? cause.message
          : 'Could not search products. Please try again.'
        setResult({ status: 'error', term, attempt, message })
      })
    }, 250)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [api, attempt, onUnauthorized, term, validationError])

  function retry() {
    setAttempt((current) => current + 1)
  }

  function changeInput(value: string) {
    setInput(value)
    setAttempt((current) => current + 1)
  }

  let state: ProductSearchState
  if (validationError) state = { status: 'invalid', term, message: validationError }
  else if (!term) state = { status: 'idle', term: '' }
  else if (result?.term === term && result.attempt === attempt) {
    state = result.status === 'ready'
      ? { status: 'ready', term, products: result.products ?? [] }
      : { status: 'error', term, message: result.message ?? 'Could not search products. Please try again.' }
  } else state = { status: 'loading', term }

  return { input, setInput: changeInput, state, retry }
}
