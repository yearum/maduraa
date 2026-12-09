
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SetStateAction,
} from 'react'
import {
  LayoutDashboard,
  ShoppingBasket,
  Package,
  Shapes,
  ChartNoAxesCombined,
  Store,
  LogOut,
  Search,
  ShoppingCart,
  Plus,
  Minus,
  CheckCircle,
  Wallet,
  AlertTriangle,
  Mail,
  Phone,
  LockKeyhole,
  ShieldCheck,
  Save,
  Printer,
} from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuthProfile } from '../hooks/useAuthProfile'
import { useDemoStore } from '../contexts/useDemoStore'
import { useAuth } from '../contexts/useAuth'
import { usePreview } from '../contexts/usePreview'
import {
  initialStoreProfile,
  loadDemoStoreProfile,
  saveDemoStoreProfile,
  type StoreProfile,
} from '../data/demoStoreProfile'
import {
  loadCategories,
  loadProducts,
  loadSales,
  saveCategories,
  saveProducts,
  saveSales,
} from '../data/localAppData'
import ReceiptDialog from '../components/ReceiptDialog'
import {
  formatRupiah,
  isProductActive,
  initialProducts,
  productCategories,
  type Product,
} from '../data/products'
import { initialDemoSales, type SaleTransaction } from '../data/sales'
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  fetchProducts,
  ProductApiError,
  updateCategory,
  type ApiCategory,
  type ApiProduct,
} from '../services/productService'
import {
  createTransaction,
  TransactionApiError,
} from '../services/transactionService'
import {
  fetchDashboardSummary,
  fetchDashboardStats,
  type DashboardStats,
  type DashboardSummary,
} from '../services/dashboardService'
import {
  fetchStoreProfile,
  updateStoreProfile as updateBackendStoreProfile,
  type StoreProfileApiData,
} from '../services/profileService'
import './DashboardPage.css'

const ProductsPage = lazy(() => import('./ProductsPage'))
const ReportsPage = lazy(() => import('./ReportsPage'))
const CategoriesPage = lazy(() => import('./CategoriesPage'))
const OverviewPage = lazy(() => import('./OverviewPage'))
const pageLoadingFallback = <div role="status" aria-live="polite">Memuat halaman...</div>
const backendProductPageSize = 100
const emptyBackendStoreProfile: StoreProfile = {
  ownerName: '',
  email: '',
  phone: '',
  pin: '',
  storeName: '',
  operatingHours: '',
  address: '',
  receiptFooter: '',
}

function toStoreProfile(profile: StoreProfileApiData): StoreProfile {
  return {
    ...emptyBackendStoreProfile,
    ownerName: profile.owner_name,
    email: profile.email,
    phone: profile.whatsapp_number ?? '',
    storeName: profile.store_name,
  }
}

type CategoryDeleteRefreshResult = {
  categoriesRefreshed: boolean
  productsRefreshed: boolean
}

type DashboardDataState = {
  key: string
  summary?: DashboardSummary
  stats?: DashboardStats
  error?: string
}

async function fetchAllBackendProducts(
  signal?: AbortSignal,
): Promise<ApiProduct[]> {
  const firstPage = await fetchProducts(
    { page: 1, limit: backendProductPageSize },
    signal,
  )
  const products = [...firstPage.data]

  for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
    const result = await fetchProducts(
      { page, limit: backendProductPageSize },
      signal,
    )
    products.push(...result.data)
  }

  return products
}

type ProfileSettingsProps = {
  profile: StoreProfile
  onChange: (field: keyof StoreProfile, value: string) => void
  onSave: (ownerName: string) => void
  saved: boolean
  canEdit: boolean
  isOwner: boolean
  backendMode: boolean
  profileReady: boolean
  profileLoading: boolean
  profileLoadError: string
  onRetryProfileLoad: () => void
  isSaving: boolean
  onLogout: () => Promise<void>
  isLoggingOut: boolean
  saveError: string
}

function ProfileSettings({
  profile,
  onChange,
  onSave,
  saved,
  canEdit,
  isOwner,
  backendMode,
  profileReady,
  profileLoading,
  profileLoadError,
  onRetryProfileLoad,
  isSaving,
  onLogout,
  isLoggingOut,
  saveError,
}: ProfileSettingsProps) {
  const [ownerName, setOwnerName] = useState(profile.ownerName)
  const initials = profile.ownerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => name[0].toUpperCase())
    .join('')

  function field(
    key: keyof StoreProfile,
    label: string,
    type = 'text',
  ) {
    return (
      <label className="profile-field">
        <span>{label}</span>
        <input
          type={type}
          value={profile[key]}
          onChange={(event) => onChange(key, event.target.value)}
          required={backendMode ? key === 'storeName' : true}
          maxLength={
            key === 'storeName' ? 100 : key === 'phone' ? 15 : undefined
          }
          pattern={
            key === 'phone'
              ? backendMode
                ? '(?:08\\d{8,13}|628\\d{8,12})'
                : '(?:08\\d{8,13}|628\\d{7,12})'
              : undefined
          }
          disabled={!canEdit || (backendMode && !profileReady)}
        />
      </label>
    )
  }

  return (
    <div className="profile-page">
      <header className="profile-page-heading">
        <div>
          <span className="profile-eyebrow">
            <Store size={13} /> PENGATURAN AKUN &amp; TOKO
          </span>
          <h2>Profil Warung &amp; Akun</h2>
          <p>Kelola identitas warung, informasi cetak struk, dan hak akses staf kasir.</p>
        </div>
        <button
          className="profile-logout"
          type="button"
          onClick={() => void onLogout()}
          disabled={isLoggingOut}
          aria-busy={isLoggingOut}
        >
          <LogOut size={14} /> {isLoggingOut ? 'Sedang keluar...' : 'Keluar Akun (Logout)'}
        </button>
      </header>

      <div className="profile-layout">
        <aside className="profile-sidebar-cards">
          <section className="profile-owner-card">
            <div className="profile-owner-avatar">{initials || 'CM'}</div>
            <h3>{profile.ownerName || 'Nama Pemilik'}</h3>
            <span className="profile-owner-badge">
              {isOwner ? 'Pemilik Warung (Owner)' : 'Kasir (Cashier)'}
            </span>
            <div className="profile-account-details">
              <div>
                <Mail size={13} />
                <span><small>Email Terdaftar</small>{profile.email}</span>
              </div>
              <div>
                <Phone size={13} />
                <span><small>Nomor WhatsApp</small>{profile.phone}</span>
              </div>
              <div>
                <LockKeyhole size={13} />
                <span><small>PIN Keamanan Kasir</small>Belum dikonfigurasi</span>
              </div>
            </div>
          </section>

          <section className="profile-access-card">
            <h3><ShieldCheck size={14} /> Batasan Hak Staf Kasir</h3>
            <p>Pengelolaan akun dan pembatasan hak akses staf belum tersedia.</p>
            <div><span>Akun aktif</span><strong>{profile.ownerName}</strong></div>
          </section>
        </aside>

        <div className="profile-main-column">
          <form
            className="profile-form-card"
            onSubmit={(event) => {
              event.preventDefault()
              if (canEdit) onSave(backendMode ? profile.ownerName : ownerName)
            }}
          >
            <div className="profile-form-heading">
              <div>
                <h3>Informasi Identitas Warung</h3>
                <p>Data ini otomatis tercetak pada bagian kepala struk belanja pembeli.</p>
              </div>
              <Store size={17} />
            </div>

            <div className="profile-fields-grid">
              <label className="profile-field">
                <span>Nama Pemilik</span>
                <input
                  type="text"
                  value={backendMode ? profile.ownerName : ownerName}
                  onChange={(event) => {
                    if (!backendMode) setOwnerName(event.target.value)
                    onChange('ownerName', event.target.value)
                  }}
                  required
                  maxLength={backendMode ? 100 : undefined}
                  disabled={!canEdit || (backendMode && !profileReady)}
                />
              </label>
              {field('storeName', 'Nama Warung')}
              {field('phone', 'Nomor WhatsApp', 'tel')}
              {field('operatingHours', 'Status Operasional')}
              {field('address', 'Alamat Lengkap Warung')}
              {field('receiptFooter', 'Pesan Kaki Struk (Footer Receipt)')}
            </div>
            <p className="profile-helper">Kalimat sapaan khas Madura yang akan tercetak otomatis di ujung bawah struk.</p>

            <button
              className="printer-status printer-off"
              type="button"
              disabled
              title="Integrasi printer belum tersedia"
            >
              <Printer size={16} />
              <span><strong>Printer Thermal Kasir</strong><small>Bluetooth / USB 58mm &amp; 80mm</small></span>
              <b>Belum Terhubung</b>
            </button>

            <div className="profile-save-row">
              {profileLoading && (
                <span role="status">Memuat profil warung...</span>
              )}
              {profileLoadError && (
                <span role="alert">
                  {profileLoadError}{' '}
                  <button type="button" onClick={onRetryProfileLoad}>
                    Coba lagi
                  </button>
                </span>
              )}
              {saveError && <span role="alert">{saveError}</span>}
              {saved && <span role="status">Perubahan profil berhasil diperbarui.</span>}
              {canEdit && (
                <button
                  className="profile-save-button"
                  type="submit"
                  disabled={isSaving || (backendMode && !profileReady)}
                >
                  <Save size={14} /> {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              )}
            </div>
          </form>

          <section className="receipt-preview-card">
            <h3>PRATINJAU STRUK CETAK</h3>
            <div className="receipt-preview">
              <strong>{profile.storeName || 'NAMA WARUNG'}</strong>
              <span>{profile.address}</span>
              <span>{profile.operatingHours}</span>
              <hr />
              <div><span>Pratinjau</span><span>Kasir: {profile.ownerName}</span></div>
              <div><b>Total Belanja:</b><b>Dihitung saat transaksi</b></div>
              <em>“{profile.receiptFooter}”</em>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

type DashboardPageProps = {
  initialSection?: string
  initialProductFormOpen?: boolean
}

function DashboardPage({
  initialSection = 'Transaksi Kasir',
  initialProductFormOpen = false,
}: DashboardPageProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { mode, signOut, updateProfileName, user } = useAuth()
  const demo = useDemoStore()
  const demoMode = mode === 'prototype'
  const preview = usePreview()
  const isCashier =
    preview.role === 'cashier' ||
    (!preview.role && user?.role === 'cashier')
  const isProfileOwner =
    mode === 'backend'
      ? user?.role === 'owner' && preview.role !== 'cashier'
      : preview.role
        ? preview.role === 'owner'
        : user?.role !== 'cashier'
  const canEditProfile =
    mode === 'backend'
      ? user?.role === 'owner' && preview.role !== 'cashier'
      : preview.role !== 'cashier' && user?.role !== 'cashier'
  const authProfile = useAuthProfile()
  const accountIdentity = demoMode
    ? `prototype:${authProfile?.identity ?? ''}`
    : authProfile?.identity ?? 'shared'
  const [menuOverride, setMenuOverride] = useState<{
    pathname: string
    menu: string
  } | null>(null)
  const activeMenu =
    menuOverride?.pathname === location.pathname
      ? menuOverride.menu
      : preview.role === 'owner' && initialSection === 'Transaksi Kasir'
        ? 'Dashboard'
        : initialSection
  const [localProductList, setLocalProductList] = useState(() =>
    mode === 'backend'
      ? []
      : demoMode && demo.data
      ? demo.data.products
      : demoMode
        ? initialProducts
        : loadProducts(accountIdentity, initialProducts),
  )
  const [backendProductList, setBackendProductList] = useState<Product[]>([])
  const [backendProductsLoading, setBackendProductsLoading] = useState(
    mode === 'backend',
  )
  const [backendProductsError, setBackendProductsError] = useState('')
  const apiProductIdByClientId = useRef(new Map<number, string>())
  const clientProductIdByApiId = useRef(new Map<string, number>())
  const nextBackendProductId = useRef(-1)
  const mapBackendProducts = useCallback((products: ApiProduct[]) => {
    return products.map((product) => {
      let clientId = clientProductIdByApiId.current.get(product.id)
      if (clientId === undefined) {
        clientId = nextBackendProductId.current
        nextBackendProductId.current -= 1
        clientProductIdByApiId.current.set(product.id, clientId)
        apiProductIdByClientId.current.set(clientId, product.id)
      }

      return {
        id: clientId,
        name: product.name,
        category: product.category_name ?? 'Tanpa Kategori',
        sku: product.sku ?? '',
        cost: Number(product.purchase_price),
        price: Number(product.selling_price),
        stock: product.stock,
        minStock: product.min_stock,
        unit: product.unit,
        posEnabled: product.is_active,
        isActive: product.is_active,
      }
    })
  }, [])
  const productList =
    mode === 'backend'
      ? backendProductList
      : demoMode
        ? demo.data?.products ?? localProductList
        : localProductList
  const [localCategories, setLocalCategories] = useState(() =>
    demoMode && demo.data
      ? demo.data.categories
      : demoMode
        ? productCategories.filter((category) => category !== 'Semua')
        : loadCategories(
            accountIdentity,
            productCategories.filter((category) => category !== 'Semua'),
          ),
  )
  const [apiCategories, setApiCategories] = useState<ApiCategory[]>([])
  const [apiCategoriesLoading, setApiCategoriesLoading] = useState(
    mode === 'backend',
  )
  const [apiCategoriesError, setApiCategoriesError] = useState('')
  const [dashboardRefreshVersion, setDashboardRefreshVersion] = useState(0)
  const dashboardRole =
    preview.role === 'cashier' ? 'cashier' : user?.role
  const dashboardRequestKey = `${dashboardRefreshVersion}:${dashboardRole ?? ''}`
  const [apiDashboardData, setApiDashboardData] =
    useState<DashboardDataState | null>(null)
  const currentDashboardData =
    apiDashboardData?.key === dashboardRequestKey ? apiDashboardData : null
  const apiDashboardSummary = currentDashboardData?.summary ?? null
  const apiDashboardStats = currentDashboardData?.stats ?? null
  const apiDashboardSummaryLoading =
    mode === 'backend' &&
    dashboardRole !== undefined &&
    currentDashboardData === null
  const apiDashboardSummaryError =
    currentDashboardData?.error ??
    (mode === 'backend' && !dashboardRole
      ? 'Peran akun tidak tersedia untuk memuat dashboard.'
      : '')
  const categories =
    mode === 'backend'
      ? apiCategories.map((apiCategory) => apiCategory.name)
      : demoMode
        ? demo.data?.categories ?? localCategories
        : localCategories
  const [inactiveCategories, setInactiveCategories] = useState<string[]>([])
  const [localSales, setLocalSales] = useState(() =>
    demoMode && demo.data
      ? demo.data.sales
      : demoMode
        ? initialDemoSales
        : loadSales(accountIdentity, initialDemoSales),
  )
  const sales = demoMode ? demo.data?.sales ?? localSales : localSales
  const [localStoreProfile, setLocalStoreProfile] = useState(() => {
    if (mode === 'backend') return emptyBackendStoreProfile
    if (demoMode && demo.data) return demo.data.storeProfile
    if (demoMode) {
      return {
        ...initialStoreProfile,
        ownerName: authProfile?.name ?? 'Pemilik Warung',
        email: authProfile?.identity ?? '',
        phone: '',
      }
    }

    const savedProfile = loadDemoStoreProfile(accountIdentity)
    const identity = authProfile?.identity ?? ''
    return {
      ...savedProfile,
      ownerName: authProfile?.name ?? savedProfile.ownerName,
      email: identity.includes('@') ? identity : '',
      phone: '',
    }
  })
  const storeProfile = demoMode
    ? demo.data?.storeProfile ?? localStoreProfile
    : localStoreProfile
  const [backendProfile, setBackendProfile] =
    useState<StoreProfileApiData | null>(null)
  const [backendProfileLoading, setBackendProfileLoading] =
    useState(mode === 'backend' && Boolean(user))
  const [backendProfileError, setBackendProfileError] = useState('')
  const [backendProfileRetry, setBackendProfileRetry] = useState(0)
  const [isSavingBackendProfile, setIsSavingBackendProfile] = useState(false)
  const backendProfileDraftVersion = useRef(0)
  const [profileSaved, setProfileSaved] = useState(false)
  const [profileSaveError, setProfileSaveError] = useState('')
  const [dataError, setDataError] = useState('')
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [category, setCategory] = useState('Semua')
  const [search, setSearch] = useState('')
  const [localCart, setLocalCart] = useState<Record<number, number>>({})
  const cart = demoMode ? demo.data?.cart ?? localCart : localCart
  const [cash, setCash] = useState('0')
  const [discount, setDiscount] = useState(0)
  const [notice, setNotice] = useState('')
  const [isSubmittingTransaction, setIsSubmittingTransaction] = useState(false)
  const isSubmittingTransactionRef = useRef(false)
  const [selectedReceipt, setSelectedReceipt] =
    useState<SaleTransaction | null>(null)

  useEffect(() => {
    if (mode !== 'backend' || !user) return

    const controller = new AbortController()
    const draftVersionAtRequest = backendProfileDraftVersion.current

    void fetchStoreProfile(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return

        setBackendProfile(profile)
        setBackendProfileError('')
        if (backendProfileDraftVersion.current === draftVersionAtRequest) {
          setLocalStoreProfile(toStoreProfile(profile))
        }
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          !(error instanceof Error && error.name === 'AbortError')
        ) {
          setBackendProfileError(
            error instanceof Error
              ? error.message
              : 'Profil warung gagal dimuat. Silakan coba lagi.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBackendProfileLoading(false)
      })

    return () => controller.abort()
  }, [mode, user, backendProfileRetry])

  useEffect(() => {
    if (mode !== 'backend') return

    const controller = new AbortController()

    void fetchCategories(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setApiCategories(result)
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          !(error instanceof Error && error.name === 'AbortError')
        ) {
          setApiCategoriesError(
            error instanceof Error
              ? error.message
              : 'Kategori gagal dimuat. Silakan coba lagi.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setApiCategoriesLoading(false)
      })

    return () => controller.abort()
  }, [mode])

  useEffect(() => {
    if (mode !== 'backend') return

    const controller = new AbortController()

    void fetchAllBackendProducts(controller.signal)
      .then((products) => {
        if (!controller.signal.aborted) {
          setBackendProductList(mapBackendProducts(products))
          setBackendProductsError('')
        }
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          !(error instanceof Error && error.name === 'AbortError')
        ) {
          setBackendProductsError(
            error instanceof Error
              ? error.message
              : 'Produk gagal dimuat. Silakan coba lagi.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBackendProductsLoading(false)
      })

    return () => controller.abort()
  }, [mapBackendProducts, mode])

  useEffect(() => {
    if (mode !== 'backend') return
    if (!dashboardRole) return

    const controller = new AbortController()
    const request =
      dashboardRole === 'owner'
        ? fetchDashboardSummary(controller.signal).then((summary) => {
            if (!controller.signal.aborted) {
              setApiDashboardData({ key: dashboardRequestKey, summary })
            }
          })
        : dashboardRole === 'cashier'
          ? fetchDashboardStats(controller.signal).then((stats) => {
              if (!controller.signal.aborted) {
                setApiDashboardData({ key: dashboardRequestKey, stats })
              }
            })
          : Promise.reject(
              new Error('Peran akun tidak dikenali untuk memuat dashboard.'),
            )

    void request
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted &&
          !(error instanceof Error && error.name === 'AbortError')
        ) {
          setApiDashboardData({
            key: dashboardRequestKey,
            error:
              error instanceof Error
                ? error.message
                : 'Data dashboard gagal dimuat. Silakan coba lagi.',
          })
        }
      })

    return () => controller.abort()
  }, [dashboardRequestKey, dashboardRole, mode])

  function setProductList(products: Product[]) {
    if (demoMode) {
      demo.updateProducts(products)
    } else {
      setLocalProductList(products)
    }
  }

  function setCategories(nextCategories: string[]) {
    if (demoMode) {
      demo.updateCategories(nextCategories)
    } else {
      setLocalCategories(nextCategories)
    }
  }

  function setSales(nextSales: SaleTransaction[]) {
    if (demoMode && demo.data) {
      demo.updateSales(nextSales)
    } else {
      setLocalSales(nextSales)
    }
  }

  function setStoreProfile(
    nextProfile: SetStateAction<StoreProfile>,
    syncUserName = false,
  ) {
    if (demoMode && demo.data) {
      const updatedProfile =
        typeof nextProfile === 'function'
          ? nextProfile(demo.data.storeProfile)
          : nextProfile
      demo.updateProfile(updatedProfile, syncUserName)
    } else {
      setLocalStoreProfile(nextProfile)
    }
  }

  function setCart(
    nextCart:
      | Record<number, number>
      | ((current: Record<number, number>) => Record<number, number>),
  ) {
    if (demoMode) {
      try {
        demo.updateCart(nextCart)
        setDataError('')
      } catch (error) {
        setDataError(
          error instanceof Error ? error.message : 'Keranjang gagal disimpan.',
        )
      }
    } else {
      setLocalCart(nextCart)
    }
  }

  async function handleLogout() {
    if (isLoggingOut) return
    setIsLoggingOut(true)

    if (preview.role) {
      preview.endPreview()
      setIsLoggingOut(false)
      navigate('/login', { replace: true })
      return
    }

    try {
      await signOut()
      if (mode === 'prototype') demo.logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setDataError(
        error instanceof Error
          ? error.message
          : 'Tidak dapat keluar dari akun. Silakan coba lagi.',
      )
    } finally {
      setIsLoggingOut(false)
    }
  }

  const ownerName =
    mode === 'backend'
      ? storeProfile.ownerName || user?.name || ''
      : authProfile?.name || storeProfile.ownerName
  const storeName =
    mode === 'backend'
      ? backendProfile?.store_name ??
        (backendProfileLoading
          ? 'Memuat profil warung...'
          : 'Profil warung tidak tersedia')
      : storeProfile.storeName || 'Nama Warung'
  const greetingFallback =
    mode === 'backend' ? 'Pengguna' : 'Pemilik Warung'
  const profileForDisplay =
    mode === 'backend'
      ? storeProfile
      : {
          ...storeProfile,
          ownerName,
          email: demoMode
            ? storeProfile.email
            : authProfile?.identity.includes('@')
              ? authProfile.identity
              : '',
        }
  const ownerInitials = ownerName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => name[0].toUpperCase())
    .join('')
  const todayLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
  const now = new Date()
  const todayKey = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  const cashReceivedToday = sales
    .filter((sale) => sale.date === todayKey && sale.payment === 'Tunai')
    .reduce((amount, sale) => amount + sale.total, 0)
  const backendTodayRevenue =
    apiDashboardSummary !== null
      ? Number(apiDashboardSummary.today_revenue)
      : apiDashboardStats !== null
        ? Number(apiDashboardStats.today_sales)
        : null
  const topbarRevenue =
    mode === 'backend' ? backendTodayRevenue : cashReceivedToday

  const filteredProducts = productList.filter((product) => {
    const matchCategory =
      category === 'Semua' || product.category === category
    const matchSearch = product.name.toLowerCase().includes(search.trim().toLowerCase())

    return (
      matchCategory &&
      matchSearch
    )
  })

  const cartItems = productList.filter((product) => (cart[product.id] ?? 0) > 0)

  const subtotal = useMemo(
    () =>
      productList.reduce(
        (total, product) =>
          total +
          (isProductActive(product) && product.posEnabled !== false
            ? product.price * Math.min(cart[product.id] ?? 0, product.stock)
            : 0),
        0,
      ),
    [cart, productList],
  )

  const total = Math.max(0, subtotal - (mode === 'backend' ? 0 : discount))
  const cashAmount = Number(cash) || 0
  const change =
    cartItems.length > 0 ? Math.max(0, cashAmount - total) : 0
  const backendCheckoutBusy =
    mode === 'backend' && isSubmittingTransaction

  function addProduct(product: Product) {
    if (!isProductActive(product) || product.posEnabled === false) {
      setNotice('Produk ini tidak aktif untuk transaksi.')
      return
    }

    if ((cart[product.id] ?? 0) >= product.stock) {
      setNotice('Stok produk tidak mencukupi.')
      return
    }

    if (cartItems.length === 0) setCash('200000')
    setCart((current) => ({
      ...current,
      [product.id]: (current[product.id] ?? 0) + 1,
    }))
    setNotice('')
  }

  function updateQuantity(id: number, amount: number) {
    const product = productList.find((item) => item.id === id)
    if (
      amount > 0 &&
      product &&
      (!isProductActive(product) || product.posEnabled === false)
    ) {
      setNotice(`${product.name} tidak aktif untuk transaksi.`)
      return
    }

    const nextQuantity = (cart[id] ?? 0) + amount
    if (nextQuantity <= 0 && cartItems.length === 1) setCash('0')

    setCart((current) => {
      const next = { ...current }
      const quantity = nextQuantity

      if (quantity <= 0) {
        delete next[id]
      } else {
        next[id] = Math.min(
          quantity,
          productList.find((product) => product.id === id)?.stock ?? quantity,
        )
      }

      return next
    })
    setNotice('')
  }

  function clearCart() {
    setCart({})
    setCash('0')
    setDiscount(0)
    setNotice('')
  }

  function getCartValidationError(): string | null {
    const entries = Object.entries(cart).filter(([, quantity]) => quantity > 0)
    if (entries.length === 0) {
      return 'Tambahkan produk ke keranjang terlebih dahulu.'
    }

    for (const [id, quantity] of entries) {
      const product = productList.find((item) => item.id === Number(id))
      if (!product) {
        return 'Produk di keranjang tidak ditemukan. Periksa kembali keranjang.'
      }
      if (product.stock === 0 || product.stock < quantity) {
        return `Stok ${product.name} tidak mencukupi. Perbarui jumlah di keranjang.`
      }
      if (!isProductActive(product) || product.posEnabled === false) {
        return `${product.name} berstatus Nonaktif dan tidak dapat ditransaksikan.`
      }
    }
    return null
  }

  async function saveTransaction() {
    if (mode === 'backend' && isSubmittingTransactionRef.current) return

    const cartValidationError = getCartValidationError()
    if (cartValidationError) {
      setNotice(cartValidationError)
      return
    }

    if (cartItems.length === 0) {
      setNotice('Tambahkan produk ke keranjang terlebih dahulu.')
      return
    }

    if (cashAmount < total) {
      setNotice('Uang yang diterima belum mencukupi.')
      return
    }

    if (mode === 'backend') {
      isSubmittingTransactionRef.current = true
      setIsSubmittingTransaction(true)
      setDataError('')

      try {
        const items = cartItems.map((product) => {
          const productId = apiProductIdByClientId.current.get(product.id)
          const quantity = cart[product.id] ?? 0
          if (!productId) {
            throw new TransactionApiError(
              `ID produk ${product.name} dari backend tidak tersedia.`,
            )
          }
          return { product_id: productId, quantity }
        })
        const result = await createTransaction(items)
        const createdAt = new Date(result.transaction.created_at)
        const date = [
          createdAt.getFullYear(),
          String(createdAt.getMonth() + 1).padStart(2, '0'),
          String(createdAt.getDate()).padStart(2, '0'),
        ].join('-')
        const time = `${String(createdAt.getHours()).padStart(2, '0')}:${String(createdAt.getMinutes()).padStart(2, '0')}`
        const productLines = result.items.map((item) => {
          const product = cartItems.find(
            (cartProduct) =>
              apiProductIdByClientId.current.get(cartProduct.id) ===
              item.product_id,
          )
          if (!product) {
            throw new TransactionApiError(
              'Produk pada respons transaksi tidak cocok dengan keranjang.',
            )
          }
          return {
            productId: product.id,
            productName: product.name,
            productCategory: product.category,
            quantity: item.quantity,
            unitPrice: Number(item.price),
            subtotal: Number(item.subtotal),
            unitCost: product.cost,
            unit: product.unit,
          }
        })
        const transactionTotal = Number(result.transaction.total_amount)
        const receivedCash =
          cashAmount >= transactionTotal ? cashAmount : undefined
        const transaction: SaleTransaction = {
          id: String(result.transaction.id),
          date,
          time,
          createdAt: result.transaction.created_at,
          items: productLines.map(
            (line) => `${line.productName} (${line.quantity}x)`,
          ),
          productLines,
          total: transactionTotal,
          profit: productLines.reduce(
            (amount, line) =>
              amount +
              ((line.unitPrice ?? 0) - (line.unitCost ?? 0)) * line.quantity,
            0,
          ),
          ...(receivedCash === undefined ? {} : { cashReceived: receivedCash }),
          paymentPersisted: false,
          payment: 'Tunai',
          status: 'Selesai',
          cashier: ownerName,
        }

        setSelectedReceipt(transaction)
        setCart({})
        setCash('0')
        setDiscount(0)
        setDataError('')
        setDashboardRefreshVersion((version) => version + 1)
        const productsRefreshed = await refreshBackendProducts()
        setNotice(
          !productsRefreshed
            ? 'Transaksi berhasil, tetapi stok terbaru gagal dimuat. Periksa koneksi sebelum transaksi berikutnya.'
            : receivedCash === undefined
              ? 'Transaksi berhasil, tetapi total backend melebihi uang diterima. Periksa pembayaran secara manual.'
              : 'Transaksi berhasil dicatat oleh server.',
        )
      } catch (error) {
        if (error instanceof TransactionApiError && error.status === 401) {
          try {
            await signOut()
            navigate('/login', { replace: true })
          } catch (sessionError) {
            setDataError(
              sessionError instanceof Error
                ? sessionError.message
                : 'Sesi berakhir dan akun tidak dapat dikeluarkan. Silakan masuk kembali.',
            )
          }
        } else {
          setDataError(
            error instanceof Error
              ? error.message
              : 'Transaksi gagal dikirim ke server.',
          )
        }
      } finally {
        isSubmittingTransactionRef.current = false
        setIsSubmittingTransaction(false)
      }
      return
    }

    if (demoMode) {
      try {
        const transaction = demo.checkout(discount, cashAmount)
        setSelectedReceipt(transaction)
        setDataError('')
        setNotice('Transaksi berhasil dicatat.')
        setCash('0')
        setDiscount(0)
      } catch (error) {
        setDataError(
          error instanceof Error ? error.message : 'Transaksi gagal disimpan.',
        )
      }
      return
    }

    const now = new Date()
    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const transaction: SaleTransaction = {
      id: `TRX-${date.replaceAll('-', '')}-${String(now.getTime()).slice(-4)}`,
      date,
      time,
      createdAt: now.toISOString(),
      items: cartItems.map(
        (product) => `${product.name} (${cart[product.id]}x)`,
      ),
      productLines: cartItems.map((product) => ({
        productId: product.id,
        productName: product.name,
        productCategory: product.category,
        quantity: cart[product.id] ?? 0,
        unitPrice: product.price,
        unitCost: product.cost,
        unit: product.unit,
      })),
      total,
      discount,
      cashReceived: cashAmount,
      profit: Math.max(
        0,
        cartItems.reduce(
          (amount, product) =>
            amount + (product.price - product.cost) * (cart[product.id] ?? 0),
          0,
        ) - discount,
      ),
      payment: 'Tunai',
      status: 'Selesai',
      cashier: ownerName,
    }
    const nextSales = [transaction, ...sales]
    const nextProducts = productList.map((product) => {
      const stock = Math.max(0, product.stock - (cart[product.id] ?? 0))
      return {
        ...product,
        stock,
        isActive: stock > 0 && product.isActive !== false,
      }
    })
    try {
      if (!demoMode) {
        saveSales(accountIdentity, nextSales)
        saveProducts(accountIdentity, nextProducts)
      }
    } catch (error) {
      setDataError(
        error instanceof Error
          ? error.message
          : 'Transaksi gagal disimpan di browser.',
      )
      return
    }
    setSales(nextSales)
    setProductList(nextProducts)
    setSelectedReceipt(transaction)
    setDataError('')
    setNotice('Transaksi berhasil dicatat.')
    setCart({})
    setCash('0')
    setDiscount(0)
  }

  function handleMenu(menu: string) {
    if (
      isCashier &&
      menu !== 'Dashboard' &&
      menu !== 'Transaksi Kasir' &&
      menu !== 'Produk'
    ) {
      return
    }
    if (mode === 'backend' && menu === 'Dashboard') {
      setDashboardRefreshVersion((version) => version + 1)
    }
    setMenuOverride({ pathname: location.pathname, menu })

    if (
      menu !== 'Transaksi Kasir' &&
      menu !== 'Dashboard' &&
      menu !== 'Profil Warung' &&
      menu !== 'Produk' &&
      menu !== 'Laporan Omzet' &&
      menu !== 'Kategori'
    ) {
      setNotice(`Menu ${menu} belum diimplementasikan.`)
    } else {
      setNotice('')
    }
  }

  function updateStoreProfile(field: keyof StoreProfile, value: string) {
    try {
      if (mode === 'backend') {
        backendProfileDraftVersion.current += 1
      }
      setStoreProfile((current) => ({ ...current, [field]: value }))
      setDataError('')
      setProfileSaveError('')
    } catch (error) {
      setDataError(
        error instanceof Error ? error.message : 'Profil warung gagal disimpan.',
      )
    }
    setProfileSaved(false)
  }

  function updateCategories(nextCategories: string[]) {
    if (mode === 'backend') return

    try {
      if (!demoMode) saveCategories(accountIdentity, nextCategories)
      setCategories(nextCategories)
      setCategory((current) =>
        current !== 'Semua' && !nextCategories.includes(current)
          ? 'Semua'
          : current,
      )
      setDataError('')
    } catch (error) {
      setDataError(
        error instanceof Error ? error.message : 'Kategori gagal disimpan.',
      )
    }
  }

  async function refreshBackendCategories(): Promise<boolean> {
    try {
      const result = await fetchCategories()
      setApiCategories(result)
      setApiCategoriesError('')
      return true
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Kategori gagal dimuat. Silakan coba lagi.'
      setApiCategoriesError(
        `Perubahan kategori berhasil disimpan, tetapi daftar kategori gagal diperbarui: ${message}`,
      )
      return false
    }
  }

  async function createBackendCategory(name: string) {
    await createCategory(name)
    await refreshBackendCategories()
  }

  async function updateBackendCategory(id: string, name: string) {
    await updateCategory(id, name)
    await refreshBackendCategories()
  }

  async function deleteBackendCategory(
    id: string,
  ): Promise<CategoryDeleteRefreshResult> {
    if (mode !== 'backend' || user?.role !== 'owner') {
      throw new ProductApiError(
        'Akses tidak diizinkan. Hanya owner yang dapat menghapus kategori.',
        403,
      )
    }

    const category = apiCategories.find((item) => item.id === id)
    await deleteCategory(id)
    const [categoriesRefreshed, productsRefreshed] = await Promise.all([
      refreshBackendCategories(),
      refreshBackendProducts(),
    ])

    if (!categoriesRefreshed) {
      setApiCategories((current) => current.filter((item) => item.id !== id))
    }
    if (category) {
      setCategory((current) =>
        current === category.name ? 'Semua' : current,
      )
    }

    return { categoriesRefreshed, productsRefreshed }
  }

  async function refreshBackendProducts(): Promise<boolean> {
    setBackendProductsLoading(true)
    try {
      const products = await fetchAllBackendProducts()
      setBackendProductList(mapBackendProducts(products))
      setBackendProductsError('')
      return true
    } catch (error) {
      setBackendProductsError(
        error instanceof Error
          ? error.message
          : 'Produk gagal diperbarui. Silakan coba lagi.',
      )
      return false
    } finally {
      setBackendProductsLoading(false)
    }
  }

  function toggleCategoryStatus(categoryName: string) {
    setInactiveCategories((current) =>
      current.includes(categoryName)
        ? current.filter((category) => category !== categoryName)
        : [...current, categoryName],
    )
  }

  function renameCategoryStatus(previousName: string, nextName: string) {
    setInactiveCategories((current) =>
      current.includes(previousName)
        ? [...current.filter((category) => category !== previousName), nextName]
        : current,
    )
  }

  async function saveStoreProfile(updatedOwnerName: string) {
    if (mode === 'backend') {
      if (user?.role !== 'owner') {
        setProfileSaved(false)
        setProfileSaveError('Hanya owner yang dapat mengubah profil warung.')
        return
      }
      if (!backendProfile) {
        setProfileSaved(false)
        setProfileSaveError('Profil belum berhasil dimuat. Coba muat ulang sebelum menyimpan.')
        return
      }

      setIsSavingBackendProfile(true)
      setProfileSaved(false)
      setProfileSaveError('')
      try {
        const updatedProfile = await updateBackendStoreProfile({
          owner_name: updatedOwnerName,
          store_name: storeProfile.storeName,
          whatsapp_number: storeProfile.phone,
        })
        const nextProfile = toStoreProfile(updatedProfile)
        backendProfileDraftVersion.current += 1
        setBackendProfile(updatedProfile)
        setLocalStoreProfile(nextProfile)
        setProfileSaved(true)
      } catch (error) {
        setProfileSaved(false)
        setProfileSaveError(
          error instanceof Error
            ? error.message
            : 'Profil warung gagal disimpan. Silakan coba lagi.',
        )
      } finally {
        setIsSavingBackendProfile(false)
      }
      return
    }

    try {
      const updatedProfile = { ...storeProfile, ownerName: updatedOwnerName.trim() }
      if (demoMode) {
        if (updatedProfile.ownerName !== authProfile?.name) {
          await updateProfileName(updatedProfile.ownerName)
        }
        setStoreProfile(updatedProfile, true)
      } else if (authProfile && updatedProfile.ownerName !== authProfile.name) {
        await updateProfileName(updatedProfile.ownerName)
      }
      if (!demoMode) {
        saveDemoStoreProfile(updatedProfile, accountIdentity)
        setStoreProfile(updatedProfile)
      }
      setProfileSaveError('')
      setProfileSaved(true)
    } catch (error) {
      setProfileSaved(false)
      setProfileSaveError(
        error instanceof Error ? error.message : 'Profil gagal disimpan.',
      )
    }
  }

  function updateProducts(nextProducts: Product[]) {
    if (!demoMode) saveProducts(accountIdentity, nextProducts)
    setProductList(nextProducts)
    setDataError('')
  }

  const cashierCategories =
    mode === 'backend'
      ? [
          ...new Set([
            ...categories,
            ...productList.map((product) => product.category),
          ]),
        ].filter((item) => item !== 'Semua')
      : [...new Set([...productCategories, ...categories])].filter(
          (item) => item !== 'Semua',
        )

  if (activeMenu === 'Profil Warung' && !isProfileOwner) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <>
    <main className="cashier-app">
      <aside className="cashier-sidebar">
        <div className="brand">
          <Store size={25} />
          <div>
            <strong>Maduraa</strong>
            <span>Sistem Kasir Toko</span>
          </div>
        </div>

        <div className="store-card">
          <Store size={18} />
          <div>
            <strong>{storeName}</strong>
            <span>
              {ownerName}
              {storeProfile.operatingHours
                ? ` · ● ${storeProfile.operatingHours}`
                : ''}
            </span>
          </div>
        </div>

        <nav className="side-menu">
          {[
            { label: 'Dashboard', icon: LayoutDashboard },
            { label: 'Transaksi Kasir', icon: ShoppingBasket },
            { label: 'Produk', icon: Package },
            ...(!isCashier
              ? [
                  { label: 'Kategori', icon: Shapes },
                  { label: 'Laporan Omzet', icon: ChartNoAxesCombined },
                ]
              : []),
            ...(isProfileOwner
              ? [{ label: 'Profil Warung', icon: Store }]
              : []),
          ].map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={activeMenu === label ? 'active' : ''}
              onClick={() => handleMenu(label)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </nav>

        <button
          className="logout-button"
          onClick={() => void handleLogout()}
          disabled={isLoggingOut}
          aria-busy={isLoggingOut}
        >
          <LogOut size={16} />
          {isLoggingOut
            ? 'Sedang keluar...'
            : preview.role
              ? 'Keluar dari Preview'
              : 'Keluar'}
        </button>
      </aside>

      <section className="cashier-main">
        <header className="cashier-topbar">
          <div>
            <h1>Halo, {ownerName || greetingFallback}!</h1>
            <p>{todayLabel}</p>
          </div>

          <div className="topbar-info">
            <span className="online-badge">
              ● Kasir Aktif
            </span>
            <span className="balance-badge">
            <Wallet size={13} /> {mode === 'backend' ? 'Omzet hari ini' : 'Kas transaksi hari ini'}: {topbarRevenue === null ? '—' : formatRupiah(topbarRevenue)}
            </span>
            <span className="user-avatar" title={ownerName}>
              {ownerInitials || (mode === 'backend' ? '—' : 'PW')}
            </span>
          </div>
        </header>

        {preview.role && (
          <div className="preview-mode-banner" role="status">
            <strong>MODE PREVIEW - DATA SEMENTARA</strong>
            <span>Role: {preview.role === 'owner' ? 'Pemilik' : 'Kasir'}</span>
        </div>
        )}

        {(dataError ||
          (mode === 'backend' &&
            backendProfileError &&
            activeMenu !== 'Profil Warung') ||
          (demoMode && demo.error)) && (
          <p className="cashier-notice" role="alert">
            {dataError ||
              (mode === 'backend' &&
                backendProfileError &&
                activeMenu !== 'Profil Warung'
                ? backendProfileError
                : '') ||
              demo.error}
          </p>
        )}

        {activeMenu === 'Dashboard' ? (
          <Suspense fallback={pageLoadingFallback}>
            <OverviewPage
              products={productList}
              categories={categories}
              sales={sales}
              backendMode={mode === 'backend'}
              apiSummary={apiDashboardSummary ?? undefined}
              apiStats={apiDashboardStats ?? undefined}
              topProductsUnavailable={
                mode === 'backend' &&
                (preview.role === 'cashier' || user?.role === 'cashier')
              }
              summaryLoading={apiDashboardSummaryLoading}
              summaryError={apiDashboardSummaryError}
              onNavigate={handleMenu}
            />
          </Suspense>
        ) : activeMenu === 'Profil Warung' ? (
          <ProfileSettings
            key={
              mode === 'backend'
                ? 'backend-profile'
                : authProfile?.name ?? storeProfile.ownerName
            }
            profile={profileForDisplay}
            onChange={updateStoreProfile}
            onSave={saveStoreProfile}
            saved={profileSaved}
            canEdit={canEditProfile}
            isOwner={isProfileOwner}
            backendMode={mode === 'backend'}
            profileReady={mode !== 'backend' || backendProfile !== null}
            profileLoading={mode === 'backend' && backendProfileLoading}
            profileLoadError={mode === 'backend' ? backendProfileError : ''}
            onRetryProfileLoad={() => {
              setBackendProfileLoading(true)
              setBackendProfileError('')
              setBackendProfileRetry((version) => version + 1)
            }}
            isSaving={mode === 'backend' && isSavingBackendProfile}
            onLogout={handleLogout}
            isLoggingOut={isLoggingOut}
            saveError={profileSaveError}
          />
        ) : activeMenu === 'Produk' ? (
          <Suspense fallback={pageLoadingFallback}>
            <ProductsPage
              initialProductFormOpen={initialProductFormOpen}
              canManageProducts={isProfileOwner}
              onBackendDataChanged={() =>
                setDashboardRefreshVersion((version) => version + 1)
              }
              localProducts={mode === 'backend' ? undefined : productList}
              localCategories={mode === 'backend' ? undefined : categories}
              onLocalProductsChange={mode === 'backend' ? undefined : updateProducts}
            />
          </Suspense>
        ) : activeMenu === 'Kategori' ? (
          <Suspense fallback={pageLoadingFallback}>
            <CategoriesPage
              categories={categories}
              apiCategories={apiCategories}
              products={productList}
              sales={sales}
              inactiveCategories={inactiveCategories}
              backendMode={mode === 'backend'}
              canDeleteCategory={mode === 'backend' && user?.role === 'owner'}
              loading={apiCategoriesLoading}
              loadError={apiCategoriesError}
              onCreateCategory={createBackendCategory}
              onUpdateCategory={updateBackendCategory}
              onDeleteCategory={deleteBackendCategory}
              onCategoriesChange={updateCategories}
              onProductsChange={updateProducts}
              onToggleCategory={toggleCategoryStatus}
              onRenameCategory={renameCategoryStatus}
            />
          </Suspense>
        ) : activeMenu === 'Laporan Omzet' ? (
          <Suspense fallback={pageLoadingFallback}>
            <ReportsPage
              sales={sales}
              storeProfile={storeProfile}
              backendMode={mode === 'backend'}
            />
          </Suspense>
        ) : (
        <div className="cashier-workspace">
          <section className="product-section">
            <div className="product-search">
              <Search size={17} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari produk (ketik beras, minyak, rokok, mie...)"
              />
              <span title="Pemindaian produk belum tersedia">▥ Pindai belum tersedia</span>
            </div>

            <div className="category-list">
              {cashierCategories.map((item) => (
                <button
                  key={item}
                  className={category === item ? 'selected' : ''}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            {notice && (
              <div className="cashier-notice" role="status">
                <AlertTriangle size={15} />
                {notice}
              </div>
            )}

            {activeMenu !== 'Transaksi Kasir' && (
              <div className="section-placeholder">
                <h2>{activeMenu}</h2>
                <p>
                  Bagian ini masih berupa tampilan awal. Fitur
                  {` ${activeMenu.toLowerCase()} `}dapat dikembangkan
                  berikutnya.
                </p>
                <button onClick={() => handleMenu('Transaksi Kasir')}>
                  Kembali ke Transaksi Kasir
                </button>
              </div>
            )}

            {activeMenu === 'Transaksi Kasir' && (
              <div className="product-grid">
                {mode === 'backend' && backendProductsLoading ? (
                  <p role="status">Memuat produk dari server...</p>
                ) : mode === 'backend' && backendProductsError ? (
                  <p role="alert">{backendProductsError}</p>
                ) : (
                  filteredProducts.map((product) => {
                    const active =
                      product.isActive !== false &&
                      product.posEnabled !== false
                    const stockAvailable = product.stock > 0
                    const available = active && stockAvailable

                    return (
                      <article
                        className={`product-card ${
                          !stockAvailable ? 'out-of-stock' : ''
                        }`}
                        key={product.id}
                      >
                        <div className="product-meta">
                          <span>{product.category}</span>
                          <span className="product-stock-status">
                            <span className={stockAvailable ? 'stock-badge' : 'stock-empty'}>
                              {stockAvailable
                                ? `Stok: ${product.stock} ${product.unit}`
                                : 'Stok Habis'}
                            </span>
                            {!active && (
                              <span className="stock-empty">Nonaktif</span>
                            )}
                          </span>
                        </div>

                        <h3>{product.name}</h3>
                        {mode === 'backend' && (
                          <small>SKU: {product.sku || '-'}</small>
                        )}
                        <strong className="product-price">
                          {formatRupiah(product.price)}
                        </strong>

                        <button
                          className="add-product"
                          disabled={
                            backendCheckoutBusy ||
                            !available ||
                            (cart[product.id] ?? 0) >= product.stock
                          }
                          onClick={() => addProduct(product)}
                        >
                          {available ? <Plus size={15} /> : null}
                          {available ? 'Tambah' : 'Produk Tidak Tersedia'}
                        </button>
                      </article>
                    )
                  })
                )}

                {!(mode === 'backend' && (backendProductsLoading || backendProductsError)) &&
                  filteredProducts.length === 0 && (
                  <p>Produk tidak ditemukan.</p>
                )}
              </div>
            )}
          </section>

          <aside className="cart-panel">
            <div className="cart-heading">
              <h2><ShoppingCart size={19} /> Keranjang Belanja</h2>
              <button onClick={clearCart} disabled={backendCheckoutBusy}>
                Kosongkan
              </button>
            </div>

            <div className="cart-subheading">
              <span>Transaksi baru</span>
              <span>{cartItems.length} Macam Barang</span>
            </div>

            <div className="stock-warning">
              <AlertTriangle size={15} />
              <div>
                <strong>Pemberitahuan Stok</strong>
                <p>Periksa stok produk sebelum menyelesaikan transaksi.</p>
              </div>
            </div>

            <div className="cart-items">
              {cartItems.length === 0 && (
                <p className="empty-cart">
                  Keranjang masih kosong. Tambahkan produk terlebih dahulu.
                </p>
              )}

              {cartItems.map((product) => {
                const quantity = cart[product.id] ?? 0
                const active =
                  product.isActive !== false &&
                  product.posEnabled !== false
                const stockSufficient = product.stock >= quantity

                return (
                  <div className="cart-item" key={product.id}>
                    <div className="cart-item-info">
                      <strong>{product.name}</strong>
                      {mode === 'backend' && (
                        <small>SKU: {product.sku || '-'}</small>
                      )}
                      <span>{formatRupiah(product.price)} / {product.unit}</span>
                      {(!active || !stockSufficient) && (
                        <span className="cart-item-warning">
                          {!active
                            ? 'Nonaktif - tidak dapat ditransaksikan'
                            : 'Stok tidak mencukupi'}
                        </span>
                      )}
                    </div>

                    <div className="quantity-control">
                      <button
                        aria-label={`Kurangi ${product.name}`}
                        disabled={backendCheckoutBusy}
                        onClick={() => updateQuantity(product.id, -1)}
                      >
                        <Minus size={13} />
                      </button>
                      <span>{quantity}</span>
                      <button
                        aria-label={`Tambah ${product.name}`}
                        disabled={
                          backendCheckoutBusy ||
                          !active ||
                          !stockSufficient ||
                          quantity >= product.stock
                        }
                        onClick={() => updateQuantity(product.id, 1)}
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    <strong className="line-total">
                      {active && stockSufficient
                        ? formatRupiah(product.price * quantity)
                        : 'Tidak tersedia'}
                    </strong>
                  </div>
                )
              })}
            </div>

            <section className="total-box">
              <div>
                <span>Subtotal</span>
                <span>{formatRupiah(subtotal)}</span>
              </div>
              <div>
                <label htmlFor="discount">Diskon/Potongan (Rp)</label>
                <input
                  id="discount"
                  type="number"
                  min="0"
                  max={subtotal}
                  value={mode === 'backend' ? 0 : discount}
                  disabled={mode === 'backend'}
                  onChange={(event) =>
                    setDiscount(
                      Math.min(subtotal, Math.max(0, Number(event.target.value))),
                    )
                  }
                />
                {mode === 'backend' && (
                  <small>Diskon belum didukung pada checkout backend.</small>
                )}
              </div>
              <div className="grand-total">
                <strong>TOTAL HARGA:</strong>
                <strong>{formatRupiah(total)}</strong>
              </div>
            </section>

            <section className="cash-section">
              <label htmlFor="cash">Uang Diterima (Tunai)</label>
              <div className="cash-input">
                <span>Rp</span>
                <input
                  id="cash"
                  type="number"
                  min="0"
                  value={cartItems.length > 0 ? cash : '0'}
                  disabled={cartItems.length === 0 || backendCheckoutBusy}
                  onChange={(event) => setCash(event.target.value)}
                />
              </div>
            </section>

            <section className="change-box">
              <div>
                <span>KEMBALIAN PELANGGAN</span>
                <strong>Kembalian:</strong>
              </div>
              <strong>{formatRupiah(change)}</strong>
            </section>

            <button
              className="save-transaction"
              onClick={saveTransaction}
              disabled={
                cartItems.length === 0 ||
                (mode === 'backend' && isSubmittingTransaction)
              }
              aria-busy={mode === 'backend' && isSubmittingTransaction}
            >
              <CheckCircle size={18} />
              {mode === 'backend' && isSubmittingTransaction
                ? 'Memproses Transaksi...'
                : 'Simpan Transaksi (Selesai)'}
            </button>

            <p className="cashier-footnote">
              Data transaksi dan stok diperbarui.
            </p>
          </aside>
          </div>
          )}
      </section>
    </main>
    {selectedReceipt && (
      <ReceiptDialog
        sale={selectedReceipt}
        storeProfile={storeProfile}
        onClose={() => setSelectedReceipt(null)}
      />
    )}
    </>
  )
}

export default DashboardPage
