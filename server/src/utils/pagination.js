const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// Reads ?limit= safely: a bad or missing value falls back to the default.
export function parseLimit(value, { fallback = DEFAULT_PAGE_SIZE, max = MAX_PAGE_SIZE } = {}) {
  return Math.min(max, Math.max(1, Number.parseInt(value, 10) || fallback));
}

// Reads ?page= and ?limit= for lists that are shown page by page.
export function parsePagination(query) {
  return { page: Math.max(1, Number.parseInt(query.page, 10) || 1), limit: parseLimit(query.limit) };
}
