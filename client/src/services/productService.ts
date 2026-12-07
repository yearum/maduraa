import { getBackendApiUrl, getBackendAuthToken } from './authAdapters'

export type ApiProduct = {
  id: string
  category_id: string | null
  category_name: string | null
  name: string
  sku: string | null
  purchase_price: number | string
  selling_price: number | string
  stock: number
  unit: string
  image_url: string | null
  is_active: boolean
  min_stock: number
  created_at: string
  updated_at: string
}

export type CreateProductPayload = {
  name: string
  selling_price: number
  purchase_price?: number
  stock: number
  unit: string
  image_url: null
  sku: string | null
  is_active: boolean
  min_stock: number
  category_id: string | null
}

export type CreatedApiProduct = Record<string, unknown> & {
  id: string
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

function isDecimalValue(value: unknown): value is number | string {
  return (
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' &&
      /^\d+(?:\.\d+)?$/.test(value) &&
      Number.isFinite(Number(value)))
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
    isDecimalValue(value.purchase_price) &&
    isDecimalValue(value.selling_price) &&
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

function isCreatedApiProduct(value: unknown): value is CreatedApiProduct {
  return isRecord(value) && typeof value.id === 'string'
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

function getWriteError(status: number, result: unknown): ProductApiError {
  const serverMessage =
    isRecord(result) && typeof result.message === 'string'
      ? result.message
      : ''

  switch (status) {
    case 400:
      return new ProductApiError(
        serverMessage || 'Data produk tidak valid. Periksa kembali isian form.',
        status,
      )
    case 401:
      return new ProductApiError(
        'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.',
        status,
      )
    case 403:
      return new ProductApiError(
        'Akses tidak diizinkan untuk menambahkan produk.',
        status,
      )
    case 409:
      return new ProductApiError('SKU sudah digunakan oleh produk lain.', status)
    default:
      return new ProductApiError(
        status >= 500
          ? 'Server produk sedang bermasalah. Silakan coba lagi nanti.'
          : serverMessage || 'Permintaan produk gagal. Silakan coba lagi.',
        status,
      )
  }
}

async function getWriteToken(): Promise<string> {
  const token = getBackendAuthToken()
  if (!token) {
    throw new ProductApiError(
      'Sesi login tidak tersedia. Silakan masuk kembali.',
      401,
    )
  }
  return token
}

export async function createProduct(
  payload: CreateProductPayload,
): Promise<CreatedApiProduct> {
  const token = await getWriteToken()
  const url = getBackendApiUrl('/products')
  let response: Response

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new ProductApiError(
      'Tidak dapat terhubung ke server produk. Periksa koneksi internet lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) throw getWriteError(response.status, result)
  if (response.status !== 201) {
    throw new ProductApiError('Server tidak mengembalikan status pembuatan produk yang diharapkan.')
  }
  if (!isRecord(result) || !isCreatedApiProduct(result.data)) {
    throw new ProductApiError('Format respons produk baru dari server tidak valid.')
  }

  return result.data
}

export async function uploadProductImage(
  productId: string,
  image: File,
): Promise<void> {
  const token = await getWriteToken()
  const formData = new FormData()
  formData.append('image', image)
  const url = getBackendApiUrl(
    `/products/${encodeURIComponent(productId)}/image`,
  )
  let response: Response

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })
  } catch {
    throw new ProductApiError(
      'Produk berhasil dibuat, tetapi foto gagal diunggah karena koneksi bermasalah.',
    )
  }

  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null)
    throw getWriteError(response.status, result)
  }
}
