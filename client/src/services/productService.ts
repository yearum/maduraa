import { getBackendApiUrl, getBackendAuthToken } from './authAdapters'

export type ApiProduct = {
  id: string
  category_id: string | null
  category_name: string | null
  name: string
  sku: string | null
  purchase_price: string
  selling_price: string
  stock: number
  unit: string
  image_url: string | null
  is_active: boolean
  min_stock: number
  created_at: string
  updated_at: string
}

export type ApiCategory = {
  id: string
  name: string
}

export type ProductPagination = {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type ProductListResult = {
  data: ApiProduct[]
  pagination: ProductPagination
}

export type ProductListQuery = {
  page: number
  limit: number
  search?: string
  categoryId?: string
}

export class ProductApiError extends Error {
  readonly status?: number

  constructor(
    message: string,
    status?: number,
  ) {
    super(message)
    this.name = 'ProductApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isDecimalString(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d+(?:\.\d+)?$/.test(value) &&
    Number.isFinite(Number(value))
  )
}

function isApiProduct(value: unknown): value is ApiProduct {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isNullableString(value.category_id) &&
    isNullableString(value.category_name) &&
    typeof value.name === 'string' &&
    isNullableString(value.sku) &&
    isDecimalString(value.purchase_price) &&
    isDecimalString(value.selling_price) &&
    typeof value.stock === 'number' &&
    Number.isFinite(value.stock) &&
    value.stock >= 0 &&
    typeof value.unit === 'string' &&
    isNullableString(value.image_url) &&
    typeof value.is_active === 'boolean' &&
    typeof value.min_stock === 'number' &&
    Number.isInteger(value.min_stock) &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string'
  )
}

function isApiCategory(value: unknown): value is ApiCategory {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string'
  )
}

function isProductPagination(value: unknown): value is ProductPagination {
  return (
    isRecord(value) &&
    typeof value.page === 'number' &&
    Number.isInteger(value.page) &&
    typeof value.limit === 'number' &&
    Number.isInteger(value.limit) &&
    typeof value.total === 'number' &&
    Number.isInteger(value.total) &&
    typeof value.totalPages === 'number' &&
    Number.isInteger(value.totalPages)
  )
}

function getErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Permintaan data tidak valid.'
    case 401:
      return 'Sesi login tidak tersedia atau sudah berakhir. Silakan masuk kembali.'
    case 403:
      return 'Anda tidak memiliki akses untuk melihat data ini.'
    case 404:
      return 'Data yang diminta tidak ditemukan.'
    case 500:
    case 502:
      return 'Server produk sedang bermasalah. Silakan coba lagi nanti.'
    default:
      return 'Permintaan produk gagal. Silakan coba lagi.'
  }
}

async function getResponse(
  path: string,
  query: URLSearchParams,
  signal?: AbortSignal,
): Promise<unknown> {
  const token = getBackendAuthToken()
  if (!token) {
    throw new ProductApiError(
      'Sesi login tidak tersedia. Silakan masuk kembali.',
    )
  }

  const url = new URL(getBackendApiUrl(path))
  query.forEach((value, key) => url.searchParams.set(key, value))
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })

  if (!response.ok) {
    throw new ProductApiError(getErrorMessage(response.status), response.status)
  }

  return response.json()
}

export async function fetchProducts(
  query: ProductListQuery,
  signal?: AbortSignal,
): Promise<ProductListResult> {
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(query.limit),
  })
  if (query.search?.trim()) params.set('search', query.search.trim())
  if (query.categoryId) params.set('category_id', query.categoryId)

  const result = await getResponse('/products', params, signal)
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !Array.isArray(result.data) ||
    !result.data.every(isApiProduct) ||
    !isProductPagination(result.pagination)
  ) {
    throw new ProductApiError('Format respons daftar produk tidak valid.')
  }

  return {
    data: result.data,
    pagination: result.pagination,
  }
}

export async function fetchCategories(
  signal?: AbortSignal,
): Promise<ApiCategory[]> {
  const result = await getResponse('/categories', new URLSearchParams(), signal)
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !Array.isArray(result.data) ||
    !result.data.every(isApiCategory)
  ) {
    throw new ProductApiError('Format respons kategori tidak valid.')
  }

  return result.data
}
