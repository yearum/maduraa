import { useEffect, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Printer,
  Search,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { formatRupiah } from '../data/products'
import type { StoreProfile } from '../data/demoStoreProfile'
import type { SaleTransaction } from '../data/sales'
import ReceiptDialog, { type BackendReceipt } from '../components/ReceiptDialog'
import {
  fetchTransactions,
  type TransactionListRecord,
} from '../services/transactionService'
import {
  fetchSalesReport,
  type SalesReport,
  type SalesReportPeriod,
} from '../services/reportService'
import './ReportsPage.css'

type Period = 'Harian' | 'Mingguan' | 'Bulanan'
type ReportTransaction = SaleTransaction | BackendReceipt
type BackendLoadState =
  | {
      version: number
      status: 'success'
      transactions: BackendReceipt[]
    }
  | {
      version: number
      status: 'error'
      error: string
    }

type BackendReportState =
  | {
      key: string
      status: 'success'
      report: SalesReport
    }
  | {
      key: string
      status: 'error'
      error: string
    }

type ReportsPageProps = {
  sales: SaleTransaction[]
  storeProfile: StoreProfile
  backendMode: boolean
}

const backendTransactionPageSize = 20

function localDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`))
}

async function fetchAllBackendTransactions(
  signal: AbortSignal,
): Promise<BackendReceipt[]> {
  const firstPage = await fetchTransactions(
    { page: 1, limit: backendTransactionPageSize },
    signal,
  )
  const { total, totalPages, limit } = firstPage.pagination

  if (
    firstPage.pagination.page !== 1 ||
    (total > 0 && (limit < 1 || totalPages < 1))
  ) {
    throw new Error('Informasi pagination transaksi dari server tidak valid.')
  }

  const records = [...firstPage.data]
  for (let page = 2; page <= totalPages; page += 1) {
    const result = await fetchTransactions({ page, limit }, signal)
    if (
      result.pagination.page !== page ||
      result.pagination.limit !== limit ||
      result.pagination.total !== total ||
      result.pagination.totalPages !== totalPages
    ) {
      throw new Error(
        'Daftar transaksi berubah saat dimuat. Muat ulang untuk memastikan semua data tampil.',
      )
    }
    records.push(...result.data)
  }

  if (records.length !== total) {
    throw new Error(
      'Daftar transaksi tidak lengkap. Muat ulang sebelum menggunakan laporan.',
    )
  }

  const transactionIds = new Set<string>()
  for (const record of records) {
    const id = String(record.id)
    if (transactionIds.has(id)) {
      throw new Error(
        'Daftar transaksi berubah saat dimuat. Muat ulang untuk memastikan semua data tampil.',
      )
    }
    transactionIds.add(id)
  }

  return records.map(toBackendReceipt)
}

function toBackendReceipt(record: TransactionListRecord): BackendReceipt {
  const createdAt = new Date(record.created_at)
  const date = localDateString(createdAt)
  const time = `${String(createdAt.getHours()).padStart(2, '0')}:${String(createdAt.getMinutes()).padStart(2, '0')}`
  const productLines = record.items.map((item) => ({
    productId: item.product_id,
    productName: item.product_name,
    quantity: item.quantity,
    unitPrice: Number(item.price),
    subtotal: Number(item.subtotal),
  }))

  return {
    source: 'backend',
    id: String(record.id),
    date,
    time,
    items: productLines.map(
      (item) => `${item.productName} (${item.quantity}x)`,
    ),
    productLines,
    total: Number(record.total_amount),
  }
}

function ReportsPage({
  sales,
  storeProfile,
  backendMode,
}: ReportsPageProps) {
  const [period, setPeriod] = useState<Period>('Harian')
  const [search, setSearch] = useState('')
  const [selectedSale, setSelectedSale] = useState<ReportTransaction | null>(null)
  const [backendLoadState, setBackendLoadState] =
    useState<BackendLoadState | null>(null)
  const [backendReportState, setBackendReportState] =
    useState<BackendReportState | null>(null)
  const [reloadVersion, setReloadVersion] = useState(0)
  const [historyPage, setHistoryPage] = useState(1)
  const today = localDateString(new Date())
  const weekStart = new Date()
  weekStart.setDate(weekStart.getDate() - 7)
  const monthStart = `${today.slice(0, 7)}-01`

  useEffect(() => {
    if (!backendMode) return

    const controller = new AbortController()

    void fetchAllBackendTransactions(controller.signal)
      .then((transactions) => {
        if (!controller.signal.aborted) {
          setBackendLoadState({
            version: reloadVersion,
            status: 'success',
            transactions,
          })
        }
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          !(error instanceof Error && error.name === 'AbortError')
        ) {
          setBackendLoadState({
            version: reloadVersion,
            status: 'error',
            error:
              error instanceof Error
                ? error.message
                : 'Riwayat transaksi gagal dimuat. Silakan coba lagi.',
          })
        }
      })

    return () => controller.abort()
  }, [backendMode, reloadVersion])

  const reportPeriod: SalesReportPeriod =
    period === 'Harian'
      ? 'daily'
      : period === 'Mingguan'
        ? 'weekly'
        : 'monthly'
  const reportKey = `${reloadVersion}:${reportPeriod}`

  useEffect(() => {
    if (!backendMode) return

    const controller = new AbortController()

    void fetchSalesReport(reportPeriod, controller.signal)
      .then((report) => {
        if (!controller.signal.aborted) {
          setBackendReportState({
            key: reportKey,
            status: 'success',
            report,
          })
        }
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          !(error instanceof Error && error.name === 'AbortError')
        ) {
          setBackendReportState({
            key: reportKey,
            status: 'error',
            error:
              error instanceof Error
                ? error.message
                : 'Ringkasan laporan gagal dimuat. Silakan coba lagi.',
          })
        }
      })

    return () => controller.abort()
  }, [backendMode, reportKey, reportPeriod])

  const currentBackendLoad =
    backendLoadState?.version === reloadVersion ? backendLoadState : null
  const backendLoading = backendMode && currentBackendLoad === null
  const backendError =
    currentBackendLoad?.status === 'error' ? currentBackendLoad.error : ''
  const backendTransactions =
    currentBackendLoad?.status === 'success'
      ? currentBackendLoad.transactions
      : null
  const currentBackendReport =
    backendReportState?.key === reportKey ? backendReportState : null
  const backendReport =
    currentBackendReport?.status === 'success'
      ? currentBackendReport.report
      : null
  const backendReportError =
    currentBackendReport?.status === 'error'
      ? currentBackendReport.error
      : ''
  const backendReportLoading = backendMode && currentBackendReport === null
  const startDate =
    period === 'Harian' ? today : period === 'Mingguan' ? localDateString(weekStart) : monthStart
  const sourceTransactions: ReportTransaction[] = backendMode
    ? backendTransactions ?? []
    : sales
  const periodSales = sourceTransactions
    .filter((sale) => sale.date >= startDate && sale.date <= today)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))

  const filteredSales = periodSales.filter((sale) => {
    const query = search.trim().toLowerCase()
    return (
      sale.id.toLowerCase().includes(query) ||
      sale.items.some((item) => item.toLowerCase().includes(query))
    )
  })
  const revenue = periodSales.reduce((total, sale) => total + sale.total, 0)
  const reportRevenue = backendMode
    ? backendReport
      ? Number(backendReport.total_revenue)
      : null
    : revenue
  const reportTransactionCount = backendMode
    ? backendReport?.total_transactions ?? null
    : periodSales.length
  const profit = backendMode
    ? backendReport
      ? Number(backendReport.total_profit_estimate)
      : null
    : periodSales.reduce(
        (total, sale) =>
          total + ('source' in sale ? 0 : sale.profit),
        0,
      )
  const cashReceived = backendMode
    ? null
    : periodSales.reduce(
        (total, sale) =>
          total +
          ('source' in sale || sale.payment !== 'Tunai' ? 0 : sale.total),
        0,
      )
  const averageTransaction =
    reportRevenue !== null && reportTransactionCount
      ? reportRevenue / reportTransactionCount
      : 0
  const margin =
    profit !== null && reportRevenue ? (profit / reportRevenue) * 100 : null
  const reportReady = !backendMode || backendReport !== null
  const historyReady = !backendMode || backendTransactions !== null
  const historyPageCount = Math.max(
    1,
    Math.ceil(filteredSales.length / backendTransactionPageSize),
  )
  const currentHistoryPage = Math.min(historyPage, historyPageCount)
  const visibleSales = backendMode
    ? filteredSales.slice(
        (currentHistoryPage - 1) * backendTransactionPageSize,
        currentHistoryPage * backendTransactionPageSize,
      )
    : filteredSales

  function printReport() {
    window.print()
  }

  return (
    <main className="reports-page">
      <header className="reports-heading">
        <div>
          <span className="reports-eyebrow"><TrendingUp size={13} /> RINGKASAN KEUANGAN</span>
          <h2>Laporan Omzet &amp; Penjualan</h2>
          <p>
            {backendMode
              ? 'Pantau omzet dari transaksi yang tercatat di server.'
              : 'Pantau pendapatan harian dan estimasi keuntungan bersih toko tanpa grafik rumit.'}
          </p>
        </div>
        <button className="reports-print" onClick={printReport}>
          <Printer size={14} /> Cetak Laporan
        </button>
      </header>

      <section className="reports-period-bar" aria-label="Periode laporan">
        <div className="reports-period-options">
          {(['Harian', 'Mingguan', 'Bulanan'] as const).map((item) => (
            <button
              key={item}
              className={period === item ? 'selected' : ''}
              onClick={() => setPeriod(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="reports-date"><CalendarDays size={13} /> {formatDate(today)}</span>
      </section>
      <p className="reports-data-note">
        {backendMode
          ? 'Ringkasan omzet dan estimasi keuntungan dimuat dari backend. Estimasi memakai harga modal produk saat ini; backend tidak menyimpan snapshot modal historis. Metode pembayaran, uang diterima, dan kembalian tidak tersedia.'
          : 'Laporan dihitung dari transaksi yang tersimpan di browser ini. Data contoh awal dapat disesuaikan atau dihapus; transaksi lokal belum tersinkron ke server.'}
      </p>
      {backendReportLoading && (
        <p role="status">Memuat ringkasan laporan dari server...</p>
      )}
      {backendMode && (backendError || backendReportError) && (
        <p role="alert">
          {[backendError, backendReportError].filter(Boolean).join(' ')}{' '}
          <button
            type="button"
            disabled={backendLoading || backendReportLoading}
            onClick={() => setReloadVersion((version) => version + 1)}
          >
            Muat ulang
          </button>
        </p>
      )}

      <section className="reports-summary">
        <article className="revenue">
          <span>TOTAL OMZET</span>
          <strong>
            {reportReady && reportRevenue !== null
              ? formatRupiah(reportRevenue)
              : '—'}
          </strong>
          <small>
            ● {reportReady ? reportTransactionCount : '—'} transaksi pada periode ini
          </small>
          <CircleDollarSign size={22} />
        </article>
        <article className="profit">
          <span>ESTIMASI KEUNTUNGAN</span>
          <strong>
            {backendMode
              ? reportReady && profit !== null
                ? formatRupiah(profit)
                : '—'
              : reportReady
                ? formatRupiah(profit ?? 0)
                : '—'}
          </strong>
          <small>
            {backendMode
              ? 'Estimasi berdasarkan harga modal produk saat ini.'
              : `Margin bersih warung: ${(margin ?? 0).toFixed(1)}%`}
          </small>
          <TrendingUp size={22} />
        </article>
        <article>
          <span>JUMLAH TRANSAKSI</span>
          <strong>
            {reportReady && reportTransactionCount !== null
              ? `${reportTransactionCount} Transaksi`
              : '—'}
          </strong>
          <small>
            {reportReady
              ? `Rata-rata: ${formatRupiah(averageTransaction)} / belanja`
              : 'Memuat data transaksi...'}
          </small>
          <Clock3 size={22} />
        </article>
        <article className="cash">
          <span>TOTAL KAS DITERIMA</span>
          <strong>
            {backendMode
              ? 'Tidak tersedia'
              : reportReady
                ? formatRupiah(cashReceived ?? 0)
                : '—'}
          </strong>
          <small>
            {backendMode
              ? 'Data pembayaran tidak disimpan oleh backend.'
              : <><CheckCircle2 size={11} /> 100% Tunai (Lunas)</>}
          </small>
          <Wallet size={22} />
        </article>
      </section>

      <section className="reports-history">
        <header>
          <div>
            <h3>Riwayat Transaksi Penjualan</h3>
            <p>Daftar struk belanja pembeli terbaru pada periode ini</p>
          </div>
          <label className="reports-search">
            <Search size={14} />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setHistoryPage(1)
              }}
              placeholder="Cari nomor struk atau barang..."
            />
          </label>
        </header>

        <div className="reports-table-scroll">
          <table className="reports-table">
            <thead>
              <tr>
                <th>NO. STRUK</th><th>WAKTU</th><th>ITEM BELANJA</th>
                <th>TOTAL BELANJA</th><th>PEMBAYARAN</th><th>STATUS</th><th>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {backendMode && backendLoading ? (
                <tr>
                  <td colSpan={7} className="reports-empty" role="status">
                    Memuat riwayat transaksi...
                  </td>
                </tr>
              ) : backendMode && backendError ? (
                <tr>
                  <td colSpan={7} className="reports-empty">
                    Riwayat transaksi belum dapat ditampilkan.
                  </td>
                </tr>
              ) : visibleSales.map((sale) => (
                <tr key={sale.id}>
                  <td><strong className="report-receipt-id">#{sale.id}</strong></td>
                  <td>{sale.time}<small>{formatDate(sale.date)}</small></td>
                  <td>
                    {sale.items.slice(0, 2).join(', ')}
                    <small>{sale.items.length} barang belanja</small>
                  </td>
                  <td><strong>{formatRupiah(sale.total)}</strong></td>
                  <td>
                    <span className="report-payment">
                      {'source' in sale ? 'Tidak tersedia' : sale.payment}
                    </span>
                  </td>
                  <td>
                    {'source' in sale ? (
                      <span title="Status transaksi tidak disediakan oleh backend.">—</span>
                    ) : (
                      <span className="report-status">{sale.status}</span>
                    )}
                  </td>
                  <td><button className="report-view-receipt" onClick={() => setSelectedSale(sale)}>Lihat Struk</button></td>
                </tr>
              ))}
              {!backendLoading &&
                !backendError &&
                filteredSales.length === 0 && (
                <tr><td colSpan={7} className="reports-empty">Belum ada transaksi yang sesuai pada periode ini.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {backendMode && historyReady && (
          <nav
            className="reports-period-options"
            aria-label="Pagination riwayat transaksi"
          >
            <span>
              {filteredSales.length === 0
                ? 'Tidak ada transaksi'
                : `Menampilkan ${(currentHistoryPage - 1) * backendTransactionPageSize + 1}–${Math.min(currentHistoryPage * backendTransactionPageSize, filteredSales.length)} dari ${filteredSales.length} transaksi`}
            </span>
            <button
              type="button"
              disabled={currentHistoryPage <= 1}
              onClick={() => setHistoryPage(currentHistoryPage - 1)}
            >
              Sebelumnya
            </button>
            <span>Halaman {currentHistoryPage} dari {historyPageCount}</span>
            <button
              type="button"
              disabled={currentHistoryPage >= historyPageCount}
              onClick={() => setHistoryPage(currentHistoryPage + 1)}
            >
              Berikutnya
            </button>
          </nav>
        )}
      </section>

      {selectedSale && (
        <ReceiptDialog
          sale={selectedSale}
          storeProfile={storeProfile}
          onClose={() => setSelectedSale(null)}
        />
      )}
    </main>
  )
}

export default ReportsPage
