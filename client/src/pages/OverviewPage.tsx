import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CirclePlus,
  Clock3,
  Package,
  ShoppingBasket,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  DEFAULT_MIN_STOCK,
  getProductStockStatus,
  type Product,
} from '../data/products'
import { formatRupiah } from '../data/products'
import type { SaleTransaction } from '../data/sales'
import type {
  DashboardStats,
  DashboardSummary,
} from '../services/dashboardService'
import './OverviewPage.css'

type OverviewPageProps = {
  products: Product[]
  categories: string[]
  sales: SaleTransaction[]
  onNavigate: (menu: string) => void
  backendMode?: boolean
  apiSummary?: DashboardSummary
  apiStats?: DashboardStats
  topProductsUnavailable?: boolean
  summaryLoading?: boolean
  summaryError?: string
}

type BestSellerEntry = {
  key: string | number
  name: string
  category?: string
  quantity: number
  unit: string
  revenue?: number
}

type LowStockEntry = {
  key: string | number
  name: string
  stock: number
  unit: string
  minStock?: number
}

function localDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function OverviewPage({
  products,
  categories,
  sales,
  onNavigate,
  backendMode = false,
  apiSummary,
  apiStats,
  topProductsUnavailable = false,
  summaryLoading = false,
  summaryError = '',
}: OverviewPageProps) {
  const today = localDateString(new Date())
  const monthStart = `${today.slice(0, 7)}-01`
  const todaySales = sales.filter((sale) => sale.date === today)
  const monthSales = sales.filter(
    (sale) => sale.date >= monthStart && sale.date <= today,
  )
  const localTodayRevenue = todaySales.reduce(
    (total, sale) => total + sale.total,
    0,
  )
  const localMonthRevenue = monthSales.reduce(
    (total, sale) => total + sale.total,
    0,
  )
  const localTodayProfit = todaySales.reduce(
    (total, sale) => total + sale.profit,
    0,
  )
  const todayRevenue =
    backendMode
      ? apiSummary
        ? Number(apiSummary.today_revenue)
        : apiStats
          ? Number(apiStats.today_sales)
          : null
      : localTodayRevenue
  const monthRevenue =
    backendMode
      ? apiSummary
        ? Number(apiSummary.month_revenue)
        : apiStats
          ? Number(apiStats.month_sales)
          : null
      : localMonthRevenue
  const todayTransactions =
    backendMode
      ? apiSummary
        ? Number(apiSummary.today_transactions)
        : apiStats
          ? apiStats.today_transactions
          : null
      : todaySales.length
  const monthProfit =
    backendMode
      ? apiSummary
        ? Number(apiSummary.month_profit_estimate)
        : null
      : localTodayProfit
  const averageTransaction =
    todayRevenue !== null && todayTransactions
      ? todayRevenue / todayTransactions
      : backendMode
        ? null
        : 0

  const bestSellers = new Map<number, number>()
  for (const sale of todaySales) {
    for (const line of sale.productLines) {
      bestSellers.set(
        line.productId,
        (bestSellers.get(line.productId) ?? 0) + line.quantity,
      )
    }
  }
  const localTopProducts = [...bestSellers.entries()]
    .map(([productId, quantity]) => ({
      product: products.find((item) => item.id === productId),
      quantity,
    }))
    .filter((item): item is { product: Product; quantity: number } =>
      Boolean(item.product),
    )
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5)

  const topProducts: BestSellerEntry[] | undefined = backendMode
    ? apiSummary?.top_products.map((product) => ({
        key: product.id,
        name: product.name,
        quantity: Number(product.total_sold),
        unit: product.unit,
      }))
    : localTopProducts.map(({ product, quantity }) => ({
        key: product.id,
        name: product.name,
        category: product.category,
        quantity,
        unit: product.unit,
        revenue: product.price * quantity,
      }))

  const localLowStockProducts = products
    .filter((product) => getProductStockStatus(product) === 'low')
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 5)
  const lowStockProducts: LowStockEntry[] | undefined = backendMode
    ? apiSummary?.low_stock_products.map((product) => ({
        key: product.id,
        name: product.name,
        stock: Number(product.stock),
        unit: product.unit,
        minStock: Number(product.min_stock),
      }))
    : localLowStockProducts.map((product) => ({
        key: product.id,
        name: product.name,
        stock: product.stock,
        unit: product.unit,
        minStock: product.minStock ?? DEFAULT_MIN_STOCK,
      }))
  const dateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${today}T12:00:00`))
  const todayStamp = today.replaceAll('-', '')
  const revenueText = (value: number | null) =>
    value === null ? '—' : formatRupiah(value)
  const profitMargin = backendMode
    ? monthProfit !== null && monthRevenue !== null && monthRevenue > 0
      ? ((monthProfit / monthRevenue) * 100).toFixed(1)
      : null
    : todayRevenue
      ? ((localTodayProfit / todayRevenue) * 100).toFixed(1)
      : '0.0'

  return (
    <main className="overview-page">
      <header className="overview-welcome">
        <div>
          <h2><span aria-hidden="true">●</span> Ringkasan Warung Hari Ini</h2>
          <p><CalendarDays size={12} /> {dateLabel}</p>
        </div>
        <button onClick={() => onNavigate('Transaksi Kasir')}>
          <CirclePlus size={14} /> Catat Transaksi Baru
        </button>
      </header>

      {backendMode && summaryLoading && (
        <p className="overview-empty" role="status">
          Memuat ringkasan dashboard dari server...
        </p>
      )}
      {backendMode && summaryError && (
        <p className="overview-empty" role="alert">{summaryError}</p>
      )}

      <section className="overview-metrics">
        <article className="today-revenue">
          <span>OMZET HARI INI</span>
          <strong>{revenueText(todayRevenue)}</strong>
          <small>
            <TrendingUp size={11} /> {todayTransactions ?? '—'} transaksi berhasil
          </small>
          <Wallet size={22} />
        </article>
        <article>
          <span>OMZET BULAN INI</span>
          <strong>{revenueText(monthRevenue)}</strong>
          <small><CalendarDays size={11} /> Akumulasi bulan berjalan</small>
          <CalendarDays size={22} />
        </article>
        <article>
          <span>JUMLAH TRANSAKSI</span>
          <strong>{todayTransactions ?? '—'} Transaksi</strong>
          <small>
            <Clock3 size={11} /> Rata-rata {revenueText(averageTransaction)} / belanja
          </small>
          <ShoppingBasket size={22} />
        </article>
        <article className="overview-profit">
          <span>
            {backendMode
              ? 'ESTIMASI KEUNTUNGAN BULAN INI'
              : 'ESTIMASI KEUNTUNGAN'}
          </span>
          <strong>{revenueText(monthProfit)}</strong>
          <small>
            {backendMode && apiStats
              ? 'Estimasi keuntungan tidak tersedia untuk akun kasir.'
              : profitMargin === null
              ? 'Margin bersih: —'
              : `Margin bersih: ${profitMargin}%`}
          </small>
          <TrendingUp size={22} />
        </article>
      </section>

      <section className="overview-quick-stats" aria-label="Ringkasan data warung">
        <article><span>Total Produk</span><strong>{products.length}</strong></article>
        <article><span>Total Kategori</span><strong>{categories.length}</strong></article>
        <article>
          <span>{backendMode ? 'Transaksi Hari Ini' : 'Total Transaksi'}</span>
          <strong>{backendMode ? todayTransactions ?? '—' : sales.length}</strong>
        </article>
      </section>

      <div className="overview-columns">
        <section className="overview-panel best-seller-panel">
          <header>
            <h3>
              <TrendingUp size={15} /> Produk Terlaris{' '}
              {backendMode ? 'Bulan Ini' : 'Hari Ini'}
            </h3>
            <span>{topProducts === undefined ? '—' : topProducts.length} Teratas</span>
          </header>
          {topProductsUnavailable ? (
            <p className="overview-empty">
              Ringkasan produk terlaris hanya tersedia untuk owner.
            </p>
          ) : topProducts?.length ? (
            <div className="best-seller-list">
              {topProducts.map((product, index) => (
                <article key={product.key}>
                  <span className={`seller-rank rank-${index + 1}`}>#{index + 1}</span>
                  <div className="seller-product">
                    <strong>{product.name}</strong>
                    {product.category && (
                      <small>Kategori: {product.category}</small>
                    )}
                  </div>
                  <span className="seller-quantity">
                    {product.quantity} {product.unit}
                  </span>
                  {product.revenue !== undefined && (
                    <strong className="seller-total">
                      {formatRupiah(product.revenue)}
                    </strong>
                  )}
                </article>
              ))}
            </div>
          ) : topProducts !== undefined ? (
            <p className="overview-empty">
              {backendMode
                ? 'Belum ada penjualan produk bulan ini.'
                : 'Belum ada transaksi hari ini.'}
            </p>
          ) : null}
          {!topProductsUnavailable && (
            <button className="overview-panel-link" onClick={() => onNavigate('Laporan Omzet')}>
              Lihat Laporan Penjualan Lengkap <ArrowRight size={12} />
            </button>
          )}
        </section>

        <section className="overview-panel low-stock-panel">
          <header>
            <h3><AlertTriangle size={15} /> Peringatan Stok Menipis</h3>
            <span>
              {lowStockProducts === undefined
                ? apiStats?.low_stock ?? '—'
                : lowStockProducts.length}{' '}
              Butuh Kulakan
            </span>
          </header>
          <div className="stock-warning-note">
            <AlertTriangle size={13} />
            <span>Perhatian: Segera kulakan barang berikut sebelum kehabisan.</span>
          </div>
          {lowStockProducts?.length ? (
            <div className="low-stock-list">
              {lowStockProducts.map((product) => (
                <article key={product.key}>
                  <span className="low-stock-icon"><Package size={13} /></span>
                  <div>
                    <strong>{product.name}</strong>
                    {product.minStock !== undefined && (
                      <small>
                        Batas minimum: {product.minStock} {product.unit}
                      </small>
                    )}
                  </div>
                  <span className="low-stock-count">
                    Sisa {product.stock} {product.unit}
                  </span>
                </article>
              ))}
            </div>
          ) : apiStats && apiStats.low_stock > 0 ? (
            <p className="overview-empty">
              {apiStats.low_stock} produk memenuhi ambang stok dashboard. Lihat rinciannya di menu Produk.
            </p>
          ) : apiStats ? (
            <p className="overview-empty">
              Tidak ada produk stok menipis berdasarkan ambang dashboard.
            </p>
          ) : lowStockProducts !== undefined ? (
            <p className="overview-empty">
              {backendMode
                ? 'Tidak ada produk stok menipis.'
                : 'Semua stok produk dalam batas aman.'}
            </p>
          ) : null}
          <button className="overview-panel-link" onClick={() => onNavigate('Produk')}>
            Kelola Stok di Menu Produk <ArrowRight size={12} />
          </button>
        </section>
      </div>

      {!backendMode && (
        <section className="overview-activity">
          <header>
            <h3>Aktivitas Transaksi Terbaru</h3>
            <button onClick={() => onNavigate('Laporan Omzet')}>Lihat semua</button>
          </header>
          {sales.length ? (
            <ul>
              {[...sales]
                .sort((a, b) =>
                  `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`),
                )
                .slice(0, 4)
                .map((sale) => (
                  <li key={sale.id}>
                    <span><strong>#{sale.id}</strong><small>{sale.time} · {sale.items.join(', ')}</small></span>
                    <strong>{formatRupiah(sale.total)}</strong>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="overview-empty">Belum ada transaksi.</p>
          )}
        </section>
      )}

      {!backendMode && (
        <span className="overview-demo-note">
          <span>●</span> Data prototipe · ID laporan hari ini #{todayStamp}
        </span>
      )}
    </main>
  )
}

export default OverviewPage
