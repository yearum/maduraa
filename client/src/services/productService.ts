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
  image_url: string | null
  sku: string | null
  is_active: boolean
  min_stock: number
  category_id: string | null
}

export type UpdateProductPayload = Partial<
  Omit<CreateProductPayload, 'image_url'>
> & {
  image_url?: string | null
}

export type ProductStats = {
  total_products: number
  low_stock_count: number
  out_of_stock_count: number
  inventory_value: number
  average_margin: number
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
  status?: 'active' | 'inactive'
  lowStock?: boolean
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

function isProductStats(value: unknown): value is ProductStats {
  return (
    isRecord(value) &&
    typeof value.total_products === 'number' &&
    Number.isInteger(value.total_products) &&
    value.total_products >= 0 &&
    typeof value.low_stock_count === 'number' &&
    Number.isInteger(value.low_stock_count) &&
    value.low_stock_count >= 0 &&
    typeof value.out_of_stock_count === 'number' &&
    Number.isInteger(value.out_of_stock_count) &&
    value.out_of_stock_count >= 0 &&
    typeof value.inventory_value === 'number' &&
    Number.isFinite(value.inventory_value) &&
    value.inventory_value >= 0 &&
    typeof value.average_margin === 'number' &&
    Number.isFinite(value.average_margin)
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
  if (query.status) params.set('status', query.status)
  if (query.lowStock !== undefined) {
    params.set('low_stock', String(query.lowStock))
  }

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

export async function fetchProductStats(
  signal?: AbortSignal,
): Promise<ProductStats> {
  const result = await getResponse('/products/stats', new URLSearchParams(), signal)
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isProductStats(result.data)
  ) {
    throw new ProductApiError('Format respons statistik produk tidak valid.')
  }

  return {
    total_products: Number(result.data.total_products),
    low_stock_count: Number(result.data.low_stock_count),
    out_of_stock_count: Number(result.data.out_of_stock_count),
    inventory_value: Number(result.data.inventory_value),
    average_margin: Number(result.data.average_margin),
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
        'Akses tidak diizinkan untuk mengelola produk.',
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

function getCategoryWriteError(
  status: number,
  result: unknown,
): ProductApiError {
  const serverMessage =
    isRecord(result) && typeof result.message === 'string'
      ? result.message
      : ''

  switch (status) {
    case 400:
      return new ProductApiError(
        serverMessage || 'Data kategori tidak valid.',
        status,
      )
    case 401:
      return new ProductApiError(
        'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.',
        status,
      )
    case 403:
      return new ProductApiError(
        serverMessage || 'Akses tidak diizinkan untuk mengelola kategori.',
        status,
      )
    case 404:
      return new ProductApiError('Kategori tidak ditemukan.', status)
    case 409:
      return new ProductApiError(
        serverMessage || 'Nama kategori sudah digunakan.',
        status,
      )
    default:
      return new ProductApiError(
        status >= 500
          ? 'Server kategori sedang bermasalah. Silakan coba lagi nanti.'
          : serverMessage || 'Permintaan kategori gagal. Silakan coba lagi.',
        status,
      )
  }
}

async function writeCategory(
  method: 'POST' | 'PUT',
  path: string,
  name: string,
): Promise<void> {
  const token = await getWriteToken()
  const url = getBackendApiUrl(path)
  let response: Response

  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name }),
    })
  } catch {
    throw new ProductApiError(
      'Tidak dapat terhubung ke server kategori. Periksa koneksi internet lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw getCategoryWriteError(response.status, result)
  }
  if (!isRecord(result) || result.status !== 'success') {
    throw new ProductApiError('Format respons kategori tidak valid.')
  }
}

export async function createCategory(name: string): Promise<void> {
  await writeCategory('POST', '/categories', name)
}

export async function updateCategory(
  id: string,
  name: string,
): Promise<void> {
  await writeCategory(
    'PUT',
    `/categories/${encodeURIComponent(id)}`,
    name,
  )
}

export async function deleteCategory(id: string): Promise<void> {
  const token = await getWriteToken()
  const url = getBackendApiUrl(`/categories/${encodeURIComponent(id)}`)
  let response: Response

  try {
    response = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new ProductApiError(
      'Kategori tidak dapat dihapus karena koneksi ke server bermasalah. Periksa koneksi lalu muat ulang kategori sebelum mencoba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw getCategoryWriteError(response.status, result)
  }
  if (response.status !== 200 || !isRecord(result) || result.status !== 'success') {
    throw new ProductApiError('Format respons penghapusan kategori tidak valid.')
  }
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
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isCreatedApiProduct(result.data)
  ) {
    throw new ProductApiError('Format respons produk baru dari server tidak valid.')
  }

  return result.data
}

export async function updateProduct(
  id: string,
  payload: UpdateProductPayload,
): Promise<void> {
  if (Object.keys(payload).length === 0) {
    throw new ProductApiError('Pilih setidaknya satu perubahan produk.', 400)
  }

  const token = await getWriteToken()
  const url = getBackendApiUrl(`/products/${encodeURIComponent(id)}`)
  let response: Response

  try {
    response = await fetch(url, {
      method: 'PUT',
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
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isRecord(result.data) ||
    result.data.id !== id
  ) {
    throw new ProductApiError('Format respons pembaruan produk tidak valid.')
  }
}

export async function deleteProduct(id: string): Promise<void> {
  const token = await getWriteToken()
  const url = getBackendApiUrl(`/products/${encodeURIComponent(id)}`)
  let response: Response

  try {
    response = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new ProductApiError(
      'Tidak dapat terhubung ke server produk. Periksa koneksi internet lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) throw getWriteError(response.status, result)
  if (response.status !== 200 || !isRecord(result) || result.status !== 'success') {
    throw new ProductApiError('Format respons penghapusan produk tidak valid.')
  }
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

  const result: unknown = await response.json().catch(() => null)
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isRecord(result.data) ||
    typeof result.data.image_url !== 'string'
  ) {
    throw new ProductApiError('Format respons unggah gambar produk tidak valid.')
  }
}
