import { getBackendApiUrl, getBackendAuthToken } from './authAdapters'

type NumericValue = number | string

export type DashboardTopProduct = {
  id: string | number
  name: string
  unit: string
  total_sold: NumericValue
}

export type DashboardLowStockProduct = {
  id: string | number
  name: string
  stock: NumericValue
  min_stock: NumericValue
  unit: string
}

export type DashboardSummary = {
  today_revenue: NumericValue
  month_revenue: NumericValue
  today_transactions: NumericValue
  month_profit_estimate: NumericValue
  top_products: DashboardTopProduct[]
  low_stock_products: DashboardLowStockProduct[]
}

export type DashboardStats = {
  total_products: number
  total_stock: number
  inventory_value: NumericValue
  out_of_stock: number
  low_stock: number
  total_categories: number
  today_transactions: number
  today_sales: NumericValue
  month_transactions: number
  month_sales: NumericValue
}

export class DashboardApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'DashboardApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNumericValue(value: unknown): value is NumericValue {
  return (
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' &&
      /^-?\d+(?:\.\d+)?$/.test(value) &&
      Number.isFinite(Number(value)))
  )
}

function isId(value: unknown): value is string | number {
  return (
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
}

function isTopProduct(value: unknown): value is DashboardTopProduct {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    typeof value.unit === 'string' &&
    isNumericValue(value.total_sold)
  )
}

function isLowStockProduct(
  value: unknown,
): value is DashboardLowStockProduct {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    isNumericValue(value.stock) &&
    Number(value.stock) >= 0 &&
    isNumericValue(value.min_stock) &&
    Number(value.min_stock) >= 0 &&
    Number.isInteger(Number(value.min_stock)) &&
    typeof value.unit === 'string'
  )
}

function isDashboardSummary(value: unknown): value is DashboardSummary {
  return (
    isRecord(value) &&
    isNumericValue(value.today_revenue) &&
    Number(value.today_revenue) >= 0 &&
    isNumericValue(value.month_revenue) &&
    Number(value.month_revenue) >= 0 &&
    isNumericValue(value.today_transactions) &&
    Number.isInteger(Number(value.today_transactions)) &&
    Number(value.today_transactions) >= 0 &&
    isNumericValue(value.month_profit_estimate) &&
    Array.isArray(value.top_products) &&
    value.top_products.every(isTopProduct) &&
    Array.isArray(value.low_stock_products) &&
    value.low_stock_products.every(isLowStockProduct)
  )
}

function isNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0
  )
}

function isDashboardStats(value: unknown): value is DashboardStats {
  return (
    isRecord(value) &&
    isNonNegativeInteger(value.total_products) &&
    isNonNegativeInteger(value.total_stock) &&
    isNumericValue(value.inventory_value) &&
    Number(value.inventory_value) >= 0 &&
    isNonNegativeInteger(value.out_of_stock) &&
    isNonNegativeInteger(value.low_stock) &&
    isNonNegativeInteger(value.total_categories) &&
    isNonNegativeInteger(value.today_transactions) &&
    isNumericValue(value.today_sales) &&
    Number(value.today_sales) >= 0 &&
    isNonNegativeInteger(value.month_transactions) &&
    isNumericValue(value.month_sales) &&
    Number(value.month_sales) >= 0
  )
}

function serverMessage(value: unknown): string {
  return isRecord(value) && typeof value.message === 'string'
    ? value.message
    : ''
}

function httpError(status: number, response: unknown): DashboardApiError {
  const message = serverMessage(response)

  switch (status) {
    case 401:
      return new DashboardApiError(
        'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.',
        status,
      )
    case 403:
      return new DashboardApiError(
        'Anda tidak memiliki akses untuk melihat data dashboard.',
        status,
      )
    case 404:
      return new DashboardApiError(
        message || 'Endpoint dashboard tidak ditemukan.',
        status,
      )
    default:
      return new DashboardApiError(
        status >= 500
          ? 'Server dashboard sedang bermasalah. Silakan coba lagi nanti.'
          : message || 'Permintaan dashboard gagal.',
        status,
      )
  }
}

async function fetchDashboardData<T>(
  path: string,
  isExpectedData: (value: unknown) => value is T,
  description: string,
  signal?: AbortSignal,
): Promise<T> {
  const token = getBackendAuthToken()
  if (!token) {
    throw new DashboardApiError(
      'Sesi login tidak tersedia. Silakan masuk kembali.',
      401,
    )
  }

  const url = getBackendApiUrl(path)
  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new DashboardApiError(
      'Tidak dapat terhubung ke server dashboard. Periksa koneksi lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) throw httpError(response.status, result)

  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isExpectedData(result.data)
  ) {
    throw new DashboardApiError(
      `Format respons ${description} dari server tidak valid.`,
    )
  }

  return result.data
}

export function fetchDashboardSummary(
  signal?: AbortSignal,
): Promise<DashboardSummary> {
  return fetchDashboardData(
    '/dashboard/summary',
    isDashboardSummary,
    'ringkasan dashboard',
    signal,
  )
}

export function fetchDashboardStats(
  signal?: AbortSignal,
): Promise<DashboardStats> {
  return fetchDashboardData(
    '/dashboard/stats',
    isDashboardStats,
    'statistik dashboard',
    signal,
  )
}
