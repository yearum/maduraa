import { getBackendApiUrl, getBackendAuthToken } from './authAdapters'

type NumericValue = number | string

export type SalesReport = {
  period: string
  total_revenue: NumericValue
  total_transactions: number
  total_profit_estimate: NumericValue
  daily_breakdown: Array<{
    date: string
    transactions: NumericValue
    revenue: NumericValue
  }>
  top_products: Array<{
    id: string | number
    name: string
    unit: string
    total_sold: NumericValue
    total_revenue: NumericValue
  }>
}

export type SalesReportPeriod = 'daily' | 'weekly' | 'monthly'

export class ReportApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ReportApiError'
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

function isReportId(value: unknown): value is string | number {
  return (
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
}

function isSalesReport(value: unknown): value is SalesReport {
  return (
    isRecord(value) &&
    typeof value.period === 'string' &&
    isNumericValue(value.total_revenue) &&
    typeof value.total_transactions === 'number' &&
    Number.isInteger(value.total_transactions) &&
    value.total_transactions >= 0 &&
    isNumericValue(value.total_profit_estimate) &&
    Array.isArray(value.daily_breakdown) &&
    value.daily_breakdown.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.date === 'string' &&
        isNumericValue(entry.transactions) &&
        isNumericValue(entry.revenue),
    ) &&
    Array.isArray(value.top_products) &&
    value.top_products.every(
      (entry) =>
        isRecord(entry) &&
        isReportId(entry.id) &&
        typeof entry.name === 'string' &&
        typeof entry.unit === 'string' &&
        isNumericValue(entry.total_sold) &&
        isNumericValue(entry.total_revenue),
    )
  )
}

function getErrorMessage(status: number, result: unknown): ReportApiError {
  const serverMessage =
    isRecord(result) && typeof result.message === 'string'
      ? result.message
      : ''

  switch (status) {
    case 401:
      return new ReportApiError(
        'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.',
        status,
      )
    case 403:
      return new ReportApiError(
        'Akses laporan omzet hanya tersedia untuk owner.',
        status,
      )
    case 404:
      return new ReportApiError(
        serverMessage || 'Endpoint laporan penjualan tidak ditemukan.',
        status,
      )
    default:
      return new ReportApiError(
        status >= 500
          ? 'Server laporan sedang bermasalah. Silakan coba lagi nanti.'
          : serverMessage || `Permintaan laporan gagal (HTTP ${status}).`,
        status,
      )
  }
}

export async function fetchSalesReport(
  period: SalesReportPeriod,
  signal?: AbortSignal,
): Promise<SalesReport> {
  const token = getBackendAuthToken()
  if (!token) {
    throw new ReportApiError(
      'Sesi login tidak tersedia. Silakan masuk kembali.',
      401,
    )
  }

  const url = new URL(getBackendApiUrl('/reports/sales'))
  url.searchParams.set('type', period)

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new ReportApiError(
      'Tidak dapat terhubung ke server laporan. Periksa koneksi lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) throw getErrorMessage(response.status, result)
  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    !isSalesReport(result.data)
  ) {
    throw new ReportApiError('Format respons laporan dari server tidak valid.')
  }

  return result.data
}
