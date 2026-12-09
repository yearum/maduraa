import { getBackendApiUrl, getBackendAuthToken } from './authAdapters'

type DecimalValue = number | string

export type CreateTransactionItem = {
  product_id: string
  quantity: number
}

export type ApiTransactionItem = {
  product_id: string
  quantity: number
  price: DecimalValue
  subtotal: DecimalValue
  product_name?: string
}

export type ApiTransactionListItem = Omit<ApiTransactionItem, 'product_name'> & {
  product_name: string
}

export type ApiTransaction = {
  id: string | number
  total_amount: DecimalValue
  created_at: string
}

export type CreatedTransaction = {
  transaction: ApiTransaction
  items: ApiTransactionItem[]
}

export type TransactionListRecord = ApiTransaction & {
  items: ApiTransactionListItem[]
}

export type TransactionPagination = {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type TransactionListResult = {
  data: TransactionListRecord[]
  pagination: TransactionPagination
}

export type TransactionListQuery = {
  page?: number
  limit?: number
}

export class TransactionApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'TransactionApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDecimalValue(value: unknown): value is DecimalValue {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0
  }

  if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value)) {
    return false
  }

  const numericValue = Number(value)
  return Number.isFinite(numericValue) && numericValue >= 0
}

function isApiTransaction(value: unknown): value is ApiTransaction {
  return (
    isRecord(value) &&
    (typeof value.id === 'string' || typeof value.id === 'number') &&
    isDecimalValue(value.total_amount) &&
    typeof value.created_at === 'string' &&
    Number.isFinite(Date.parse(value.created_at))
  )
}

function isApiTransactionItem(value: unknown): value is ApiTransactionItem {
  return (
    isRecord(value) &&
    typeof value.product_id === 'string' &&
    Number.isInteger(value.quantity) &&
    Number(value.quantity) > 0 &&
    isDecimalValue(value.price) &&
    isDecimalValue(value.subtotal) &&
    (value.product_name === undefined ||
      typeof value.product_name === 'string')
  )
}

function isApiTransactionListItem(
  value: unknown,
): value is ApiTransactionListItem {
  return (
    isApiTransactionItem(value) &&
    typeof value.product_name === 'string' &&
    value.product_name.trim().length > 0
  )
}

function isTransactionPagination(
  value: unknown,
): value is TransactionPagination {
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

function isTransactionListRecord(
  value: unknown,
): value is TransactionListRecord {
  if (!isRecord(value) || !Array.isArray(value.items)) return false
  const items = value.items
  return (
    isApiTransaction(value) &&
    items.every(isApiTransactionListItem)
  )
}

function getServerMessage(result: unknown): string {
  return isRecord(result) && typeof result.message === 'string'
    ? result.message
    : ''
}

function getTransactionError(
  status: number,
  result: unknown,
): TransactionApiError {
  const serverMessage = getServerMessage(result)

  switch (status) {
    case 400:
      return new TransactionApiError(
        serverMessage ||
          'Transaksi tidak valid. Periksa kembali jumlah produk dan stok.',
        status,
      )
    case 401:
      return new TransactionApiError(
        'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.',
        status,
      )
    case 403:
      return new TransactionApiError(
        'Anda tidak memiliki akses untuk mengelola transaksi.',
        status,
      )
    case 404:
      return new TransactionApiError(
        serverMessage || 'Produk atau transaksi tidak ditemukan.',
        status,
      )
    default:
      return new TransactionApiError(
        status >= 500
          ? 'Server transaksi sedang bermasalah. Silakan coba lagi nanti.'
          : serverMessage || 'Permintaan transaksi gagal. Silakan coba lagi.',
        status,
      )
  }
}

function getToken(): string {
  const token = getBackendAuthToken()
  if (!token) {
    throw new TransactionApiError(
      'Sesi login tidak tersedia. Silakan masuk kembali.',
      401,
    )
  }
  return token
}

async function request(
  path: string,
  init: RequestInit,
): Promise<{ response: Response; result: unknown }> {
  const token = getToken()
  const url = getBackendApiUrl(path)
  let response: Response

  try {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${token}`)
    response = await fetch(url, {
      ...init,
      headers,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new TransactionApiError(
      'Tidak dapat terhubung ke server transaksi. Periksa koneksi lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw getTransactionError(response.status, result)
  }

  return { response, result }
}

export async function createTransaction(
  items: CreateTransactionItem[],
): Promise<CreatedTransaction> {
  if (
    items.length === 0 ||
    items.some(
      (item) =>
        !item.product_id.trim() ||
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0,
    )
  ) {
    throw new TransactionApiError(
      'Keranjang transaksi tidak valid. Periksa produk dan jumlahnya.',
      400,
    )
  }

  const { response, result } = await request('/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  })

  if (
    response.status !== 201 ||
    !isRecord(result) ||
    result.status !== 'success' ||
    !isRecord(result.data) ||
    !isApiTransaction(result.data.transaction) ||
    !Array.isArray(result.data.items) ||
    !result.data.items.every(isApiTransactionItem)
  ) {
    throw new TransactionApiError(
      'Format respons transaksi dari server tidak valid.',
    )
  }

  return {
    transaction: result.data.transaction,
    items: result.data.items,
  }
}

export async function fetchTransactions(
  query: TransactionListQuery = {},
  signal?: AbortSignal,
): Promise<TransactionListResult> {
  const page = query.page ?? 1
  const limit = query.limit ?? 20
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1
  ) {
    throw new TransactionApiError(
      'Halaman dan batas data transaksi harus berupa bilangan positif.',
      400,
    )
  }

  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const { result } = await request(`/transactions?${params.toString()}`, {
    method: 'GET',
    signal,
  })

  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isRecord(result.data) ||
    !Array.isArray(result.data.transactions) ||
    !result.data.transactions.every(isTransactionListRecord) ||
    !isTransactionPagination(result.data.pagination)
  ) {
    throw new TransactionApiError(
      'Format respons daftar transaksi dari server tidak valid.',
    )
  }

  return {
    data: result.data.transactions,
    pagination: result.data.pagination,
  }
}
