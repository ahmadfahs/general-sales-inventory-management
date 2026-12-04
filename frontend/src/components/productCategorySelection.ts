import type { Category } from '../services/categories'

/** Use the explicit placeholder when the requested category is absent from the options. */
export function resolveProductCategory(
  categories: Pick<Category, 'id'>[],
  requested: number | '',
): number | '' {
  return categories.some(({ id }) => id === requested) ? requested : ''
}
