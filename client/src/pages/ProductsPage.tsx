import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  CirclePlus,
  Download,
  PackageCheck,
  Pencil,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import {
  DEFAULT_MIN_STOCK,
  formatRupiah,
  type Product,
} from '../data/products'
import ProductFormPage from './ProductFormPage'
import {
  createProduct,
  deleteProduct,
  fetchCategories,
  fetchProducts,
  fetchProductStats,
  ProductApiError,
  updateProduct,
  uploadProductImage,
  type ApiCategory,
  type ApiProduct,
  type CreateProductPayload,
  type CreatedApiProduct,
  type ProductPagination,
  type ProductStats,
} from '../services/productService'
import './ProductsPage.css'

type ProductsPageProps = {
  initialProductFormOpen?: boolean
  onBackendDataChanged?: () => void
  localProducts?: Product[]
  localCategories?: string[]
  onLocalProductsChange?: (products: Product[]) => void
  canManageProducts?: boolean
}

type ProductStatsLoadState =
  | {
      version: number
      status: 'success'
      stats: ProductStats
    }
  | {
      version: number
      status: 'error'
      error: string
    }

const pendingProductNoticeKey = 'maduraa.products.pending-notice.v1'

function getErrorMessage(
  error: unknown,
  resource: 'produk' | 'kategori' = 'produk',
): string {
  if (error instanceof ProductApiError) return error.message
  if (error instanceof Error) return error.message
  return `Tidak dapat memuat data ${resource}. Silakan coba lagi.`
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function toApiProduct(product: Product): ApiProduct {
  return {
    id: String(product.id),
    category_id: product.category || null,
    category_name: product.category || null,
    name: product.name,
    sku: product.sku || null,
    purchase_price: product.cost,
    selling_price: product.price,
    stock: product.stock,
    unit: product.unit,
    image_url: product.imageUrl ?? null,
    is_active: product.isActive !== false && product.posEnabled !== false,
    min_stock: product.minStock ?? DEFAULT_MIN_STOCK,
    created_at: '',
    updated_at: '',
  }
}

function readImageAsDataUrl(image: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Foto produk tidak dapat dibaca.'))
      }
    }
    reader.onerror = () => reject(new Error('Foto produk tidak dapat dibaca.'))
    reader.readAsDataURL(image)
  })
}

function ProductsPage({
  initialProductFormOpen = false,
  onBackendDataChanged,
  localProducts = [],
  localCategories = [],
  onLocalProductsChange,
  canManageProducts,
}: ProductsPageProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { mode, user, signOut } = useAuth()
  const backendMode = mode === 'backend'
  const isOwner = canManageProducts ?? user?.role === 'owner'
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [stockFilter, setStockFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [products, setProducts] = useState<ApiProduct[]>([])
  const [editingProduct, setEditingProduct] = useState<ApiProduct | null>(null)
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null)
  const [updatingStatusProductId, setUpdatingStatusProductId] =
    useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [categoriesLoaded, setCategoriesLoaded] = useState(false)
  const [pagination, setPagination] = useState<ProductPagination>({
    page: 1,
    limit: 8,
    total: 0,
    totalPages: 0,
  })
  const [categoriesError, setCategoriesError] = useState('')
  const [allProductsTotal, setAllProductsTotal] = useState<number | null>(null)
  const [productStatsLoadState, setProductStatsLoadState] =
    useState<ProductStatsLoadState | null>(null)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [saveNotice, setSaveNotice] = useState(
    () => window.sessionStorage.getItem(pendingProductNoticeKey) ?? '',
  )
  const [requestState, setRequestState] = useState({
    key: '',
    loading: true,
    error: '',
  })
  const pageSize = 8
  const requestKey = JSON.stringify([
    page,
    search,
    categoryId,
    stockFilter,
    refreshVersion,
  ])
  const loading =
    requestState.key !== requestKey || requestState.loading
  const error =
    requestState.key === requestKey ? requestState.error : ''
  const routeSaveNotice =
    isRecord(location.state) && typeof location.state.productSaveNotice === 'string'
      ? location.state.productSaveNotice
      : ''
  const localProductRecords = useMemo(
    () => localProducts.map(toApiProduct),
    [localProducts],
  )
  const localCategoryRecords = useMemo(() => {
    const names = new Set([
      ...localCategories,
      ...localProducts.map((product) => product.category),
    ])
    return [...names]
      .filter((name) => name && name !== 'Semua')
      .map((name) => ({ id: name, name }))
  }, [localCategories, localProducts])
  const filteredLocalProducts = useMemo(
    () =>
      localProductRecords.filter((product) => {
        const matchesSearch = product.name
          .toLowerCase()
          .includes(search.toLowerCase())
        const matchesCategory =
          !categoryId || product.category_id === categoryId
        const matchesStock =
          stockFilter === 'low'
            ? product.stock > 0 && product.stock <= product.min_stock
            : stockFilter === 'not-low'
              ? product.stock === 0 || product.stock > product.min_stock
              : stockFilter === 'inactive'
                ? !product.is_active
                : true

        return matchesSearch && matchesCategory && matchesStock
      }),
    [categoryId, localProductRecords, search, stockFilter],
  )
  const localTotalPages = Math.ceil(filteredLocalProducts.length / pageSize)
  const displayedPagination: ProductPagination = backendMode
    ? pagination
    : {
        page,
        limit: pageSize,
        total: filteredLocalProducts.length,
        totalPages: localTotalPages,
      }
  const displayedCurrentPage = Math.min(
    page,
    Math.max(1, displayedPagination.totalPages),
  )
  const displayedProducts = backendMode
    ? products
    : filteredLocalProducts.slice(
        (displayedCurrentPage - 1) * pageSize,
        displayedCurrentPage * pageSize,
      )
  const displayedCategories = backendMode ? categories : localCategoryRecords
  const displayedCategoriesError = backendMode ? categoriesError : ''
  const displayedCategoriesLoaded = backendMode ? categoriesLoaded : true
  const localStats = useMemo<ProductStats>(() => {
    const pricedProducts = localProducts.filter((product) => product.price > 0)
    return {
      total_products: localProducts.length,
      low_stock_count: localProducts.filter(
        (product) =>
          product.stock > 0 &&
          product.stock <= (product.minStock ?? DEFAULT_MIN_STOCK),
      ).length,
      out_of_stock_count: localProducts.filter(
        (product) => product.stock === 0,
      ).length,
      inventory_value: localProducts.reduce(
        (total, product) => total + product.cost * product.stock,
        0,
      ),
      average_margin:
        pricedProducts.length === 0
          ? 0
          : pricedProducts.reduce(
              (total, product) =>
                total + ((product.price - product.cost) / product.price) * 100,
              0,
            ) / pricedProducts.length,
    }
  }, [localProducts])

  useEffect(() => {
    window.sessionStorage.removeItem(pendingProductNoticeKey)
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)

    return () => window.clearTimeout(timeout)
  }, [searchInput])

  useEffect(() => {
    if (!backendMode) return

    const controller = new AbortController()
    void fetchCategories(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setCategories(result)
          setCategoriesLoaded(true)
        }
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted && !isAbortError(requestError)) {
          setCategoriesError(getErrorMessage(requestError, 'kategori'))
          setCategoriesLoaded(true)
        }
      })

    return () => controller.abort()
  }, [backendMode])

  useEffect(() => {
    if (!backendMode) return

    const controller = new AbortController()

    void fetchProducts(
      {
        page,
        limit: pageSize,
        search,
        categoryId,
        ...(stockFilter === 'low'
          ? { lowStock: true }
          : stockFilter === 'not-low'
            ? { lowStock: false }
            : {}),
        ...(stockFilter === 'inactive' ? { status: 'inactive' as const } : {}),
      },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return
        setProducts(result.data)
        setPagination(result.pagination)
        setRequestState({ key: requestKey, loading: false, error: '' })
        if (!search && !categoryId && stockFilter === 'all') {
          setAllProductsTotal(result.pagination.total)
        }
        if (page > Math.max(1, result.pagination.totalPages)) {
          setPage(Math.max(1, result.pagination.totalPages))
        }
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted && !isAbortError(requestError)) {
          setRequestState({
            key: requestKey,
            loading: false,
            error: getErrorMessage(requestError),
          })
        }
      })

    return () => controller.abort()
  }, [backendMode, categoryId, page, refreshVersion, requestKey, search, stockFilter])

  useEffect(() => {
    if (!backendMode) return

    const controller = new AbortController()

    void fetchProductStats(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setProductStatsLoadState({
            version: refreshVersion,
            status: 'success',
            stats: result,
          })
        }
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted && !isAbortError(requestError)) {
          setProductStatsLoadState({
            version: refreshVersion,
            status: 'error',
            error: getErrorMessage(requestError),
          })
        }
      })

    return () => controller.abort()
  }, [backendMode, refreshVersion])

  const currentProductStatsLoad =
    productStatsLoadState?.version === refreshVersion
      ? productStatsLoadState
      : null
  const backendProductStats =
    currentProductStatsLoad?.status === 'success'
      ? currentProductStatsLoad.stats
      : null
  const productStats = backendMode ? backendProductStats : localStats
  const productStatsLoading = backendMode && currentProductStatsLoad === null
  const productStatsError = backendMode
    ? currentProductStatsLoad?.status === 'error'
      ? currentProductStatsLoad.error
      : ''
    : ''

  const pageCount = Math.max(1, displayedPagination.totalPages)
  const currentPage = Math.min(page, pageCount)

  async function saveProduct(
    payload: CreateProductPayload,
    image: File | null,
  ) {
    if (!backendMode) {
      if (!onLocalProductsChange) {
        throw new Error('Penyimpanan produk lokal tidak tersedia.')
      }

      const existingProduct = editingProduct
        ? localProducts.find(
            (product) => product.id === Number(editingProduct.id),
          )
        : undefined
      if (editingProduct && !existingProduct) {
        throw new Error('Produk lokal yang akan diperbarui tidak ditemukan.')
      }

      const id =
        existingProduct?.id ??
        Math.max(0, ...localProducts.map((product) => product.id)) + 1
      const imageUrl = image
        ? await readImageAsDataUrl(image)
        : payload.image_url ?? undefined
      const nextProduct: Product = {
        id,
        name: payload.name,
        category:
          localCategories.find((category) => category === payload.category_id) ??
          payload.category_id ??
          'Lainnya',
        sku: payload.sku ?? '',
        cost: payload.purchase_price ?? existingProduct?.cost ?? 0,
        price: payload.selling_price,
        stock: payload.stock,
        minStock: payload.min_stock,
        unit: payload.unit,
        ...(imageUrl ? { imageUrl } : {}),
        ...(existingProduct?.barcode
          ? { barcode: existingProduct.barcode }
          : {}),
        ...(existingProduct?.location
          ? { location: existingProduct.location }
          : {}),
        posEnabled: payload.is_active,
        isActive: payload.is_active,
      }
      const nextProducts = existingProduct
        ? localProducts.map((product) =>
            product.id === existingProduct.id ? nextProduct : product,
          )
        : [...localProducts, nextProduct]
      onLocalProductsChange(nextProducts)

      const successMessage = `Produk berhasil ${existingProduct ? 'diperbarui' : 'ditambahkan'} pada mode prototype.`
      setSaveNotice(successMessage)
      setActionError('')
      setEditingProduct(null)
      navigate('/dashboard/products', {
        replace: true,
        state: { productSaveNotice: successMessage },
      })
      return
    }

    let productId: string
    const updated = editingProduct !== null
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload)
        productId = editingProduct.id
      } else {
        const createdProduct: CreatedApiProduct = await createProduct(payload)
        productId = createdProduct.id
      }
      onBackendDataChanged?.()
    } catch (requestError) {
      if (requestError instanceof ProductApiError && requestError.status === 401) {
        await signOut()
        navigate('/login', { replace: true })
        return
      }
      throw requestError
    }

    let imageWarning = ''
    if (image) {
      try {
        await uploadProductImage(productId, image)
      } catch (requestError) {
        if (requestError instanceof ProductApiError && requestError.status === 401) {
          window.sessionStorage.setItem(
            pendingProductNoticeKey,
            `Produk berhasil ${updated ? 'diperbarui' : 'dibuat'}, tetapi gambar belum berhasil diunggah. Perubahan produk tetap tersimpan. Pesan ini akan tampil kembali di daftar produk setelah Anda login.`,
          )
          await signOut()
          navigate('/login', { replace: true })
          return
        }
        imageWarning = requestError instanceof Error
          ? `Produk berhasil ${updated ? 'diperbarui' : 'dibuat'}, tetapi foto gagal diunggah: ${requestError.message}`
          : `Produk berhasil ${updated ? 'diperbarui' : 'dibuat'}, tetapi foto gagal diunggah.`
      }
    }

    const successMessage =
      imageWarning || `Produk berhasil ${updated ? 'diperbarui' : 'ditambahkan'}.`
    setSaveNotice(successMessage)
    setActionError('')
    setEditingProduct(null)
    setRefreshVersion((version) => version + 1)
    navigate('/dashboard/products', {
      replace: true,
      state: { productSaveNotice: successMessage },
    })
  }

  async function removeProduct(product: ApiProduct) {
    if (!isOwner || deletingProductId !== null) return
    if (
      !window.confirm(
        backendMode
          ? `Hapus produk "${product.name}"? Penghapusan dapat ditolak jika produk sudah dipakai dalam transaksi.`
          : `Hapus produk "${product.name}"?`,
      )
    ) {
      return
    }

    setDeletingProductId(product.id)
    setActionError('')
    setSaveNotice('')
    if (!backendMode) {
      try {
        if (!onLocalProductsChange) {
          throw new Error('Penyimpanan produk lokal tidak tersedia.')
        }
        onLocalProductsChange(
          localProducts.filter((item) => item.id !== Number(product.id)),
        )
        setSaveNotice('Produk berhasil dihapus.')
      } catch (requestError) {
        setActionError(getErrorMessage(requestError))
      } finally {
        setDeletingProductId(null)
      }
      return
    }

    try {
      await deleteProduct(product.id)
      setSaveNotice('Produk berhasil dihapus.')
      onBackendDataChanged?.()
      setRefreshVersion((version) => version + 1)
    } catch (requestError) {
      if (requestError instanceof ProductApiError && requestError.status === 401) {
        try {
          await signOut()
          navigate('/login', { replace: true })
        } catch (sessionError) {
          setActionError(
            sessionError instanceof Error
              ? sessionError.message
              : 'Sesi berakhir dan akun tidak dapat dikeluarkan.',
          )
        }
      } else {
        setActionError(getErrorMessage(requestError))
      }
    } finally {
      setDeletingProductId(null)
    }
  }

  async function toggleProductStatus(product: ApiProduct) {
    if (!isOwner || updatingStatusProductId !== null) return

    setUpdatingStatusProductId(product.id)
    setActionError('')
    setSaveNotice('')
    if (!backendMode) {
      try {
        if (!onLocalProductsChange) {
          throw new Error('Penyimpanan produk lokal tidak tersedia.')
        }
        onLocalProductsChange(
          localProducts.map((item) =>
            item.id === Number(product.id)
              ? {
                  ...item,
                  isActive: !product.is_active,
                  posEnabled: !product.is_active,
                }
              : item,
          ),
        )
        setSaveNotice(
          product.is_active
            ? 'Produk berhasil dinonaktifkan.'
            : 'Produk berhasil diaktifkan.',
        )
      } catch (requestError) {
        setActionError(getErrorMessage(requestError))
      } finally {
        setUpdatingStatusProductId(null)
      }
      return
    }

    try {
      await updateProduct(product.id, { is_active: !product.is_active })
      setSaveNotice(
        product.is_active
          ? 'Produk berhasil dinonaktifkan.'
          : 'Produk berhasil diaktifkan.',
      )
      onBackendDataChanged?.()
      setRefreshVersion((version) => version + 1)
    } catch (requestError) {
      if (requestError instanceof ProductApiError && requestError.status === 401) {
        try {
          await signOut()
          navigate('/login', { replace: true })
        } catch (sessionError) {
          setActionError(
            sessionError instanceof Error
              ? sessionError.message
              : 'Sesi berakhir dan akun tidak dapat dikeluarkan.',
          )
        }
      } else {
        setActionError(getErrorMessage(requestError))
      }
    } finally {
      setUpdatingStatusProductId(null)
    }
  }

  if ((editingProduct || initialProductFormOpen) && isOwner) {
    return (
      <ProductFormPage
        categories={displayedCategories}
        categoriesError={displayedCategoriesError}
        product={editingProduct ?? undefined}
        onSave={saveProduct}
        onCancel={() => {
          if (editingProduct) {
            setEditingProduct(null)
          } else {
            navigate('/dashboard/products')
          }
        }}
      />
    )
  }

  function exportProducts() {
    const rows = [
      ['SKU', 'Nama Produk', 'Kategori', 'Harga Beli', 'Harga Jual', 'Stok', 'Satuan'],
      ...displayedProducts.map((product) => [
        product.sku ?? '-',
        product.name,
        product.category_name ?? '-',
        String(Number(product.purchase_price)),
        String(Number(product.selling_price)),
        String(product.stock),
        product.unit,
      ]),
    ]
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
      .join('\r\n')
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'daftar-produk.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="inventory-page">
      <header className="inventory-heading">
        <div>
          <h2>Daftar Produk Warung</h2>
          <p>Kelola data barang dagangan, harga beli, harga jual, dan stok kelontong.</p>
        </div>
        {isOwner && <button
          className="inventory-add-button"
          type="button"
          onClick={() => {
            setSaveNotice('')
            navigate('/dashboard/product-form')
          }}
        >
          <CirclePlus size={15} /> Tambah Produk Baru
        </button>}
      </header>

      {(routeSaveNotice || saveNotice) && (
        <p className="product-form-error" role="status">
          {routeSaveNotice || saveNotice}
        </p>
      )}
      {actionError && <p role="alert">{actionError}</p>}
      {productStatsError && <p role="alert">{productStatsError}</p>}

      <div className="inventory-stats">
        <article>
          <span>TOTAL ITEM PRODUK</span>
          <strong>
            {productStats?.total_products ??
              (backendMode ? allProductsTotal : localProducts.length) ??
              '—'}
          </strong>
          <small>
            {displayedCategoriesLoaded && !displayedCategoriesError
              ? displayedCategories.length
              : '—'}{' '}
            kategori
          </small>
          <PackageCheck size={22} />
        </article>
        <article className="critical">
          <span>STOK MENIPIS / KRITIS</span>
          <strong>
            {productStatsLoading
              ? '—'
              : productStats?.low_stock_count ?? '—'}
          </strong>
          <small>
            {productStats
              ? `${productStats.out_of_stock_count} produk stok habis`
              : 'Statistik produk tidak tersedia'}
          </small>
          <AlertTriangle size={22} />
        </article>
        <article>
          <span>NILAI MODAL STOK</span>
          <strong>
            {productStats
              ? formatRupiah(productStats.inventory_value)
              : '—'}
          </strong>
          <small>
            {productStats ? 'Nilai modal seluruh stok' : 'Statistik produk tidak tersedia'}
          </small>
          <Banknote size={22} />
        </article>
        <article className="margin">
          <span>POTENSI MARGIN RATA-RATA</span>
          <strong>
            {productStats ? `${productStats.average_margin.toFixed(2)}%` : '—'}
          </strong>
          <small>
            {productStats
              ? 'Rata-rata per produk dengan harga jual'
              : 'Statistik produk tidak tersedia'}
          </small>
          <TrendingUp size={22} />
        </article>
      </div>

      <div className="inventory-toolbar">
        <label className="inventory-search">
          <Search size={15} />
          <input
            value={searchInput}
            onChange={(event) => {
              setSearchInput(event.target.value)
            }}
            placeholder="Ketik nama produk..."
          />
        </label>
        <select
          aria-label="Filter kategori"
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value)
            setPage(1)
          }}
        >
          <option value="">Semua</option>
          {displayedCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter stok"
          value={stockFilter}
          onChange={(event) => {
            setStockFilter(event.target.value)
            setPage(1)
          }}
        >
          <option value="all">Semua Stok</option>
          <option value="not-low">Tidak Menipis (termasuk habis)</option>
          <option value="low">Stok Menipis</option>
          <option value="inactive">Nonaktif</option>
        </select>
        <span className="inventory-result-count">
          Menampilkan {displayedProducts.length} dari {displayedPagination.total} produk
        </span>
        <button
          className="inventory-export"
          aria-label="Unduh daftar produk sebagai CSV"
          title="Unduh CSV"
          onClick={exportProducts}
        >
          <Download size={15} />
        </button>
      </div>

      <div className="inventory-table-wrap">
        <table className="inventory-table">
          <thead>
            <tr>
              <th>FOTO</th><th>NAMA PRODUK</th><th>KATEGORI</th>
              <th>HARGA BELI</th><th>HARGA JUAL</th>
              <th>STOK &amp; SATUAN</th><th>STATUS</th><th>AKSI</th>
            </tr>
          </thead>
          <tbody>
            {displayedCategoriesError && (
              <tr>
                <td className="inventory-empty" colSpan={8} role="alert">
                  {displayedCategoriesError}
                </td>
              </tr>
            )}
            {backendMode && loading ? (
              <tr>
                <td className="inventory-empty" colSpan={8} role="status">
                  Memuat produk...
                </td>
              </tr>
            ) : backendMode && error ? (
              <tr>
                <td className="inventory-empty" colSpan={8} role="alert">
                  {error}
                </td>
              </tr>
            ) : displayedProducts.map((product) => (
              <tr key={product.id}>
                <td>
                  <div className="inventory-product-image">
                    {product.image_url
                      ? <img src={product.image_url} alt="" />
                      : <PackageCheck size={19} />}
                  </div>
                </td>
                <td><strong>{product.name}</strong><small>SKU: {product.sku ?? '-'}</small></td>
                <td><span className="inventory-category">{product.category_name ?? '-'}</span></td>
                <td>{formatRupiah(Number(product.purchase_price))}</td>
                <td><strong>{formatRupiah(Number(product.selling_price))}</strong></td>
                <td><strong>{product.stock}</strong> {product.unit}</td>
                <td>
                  {product.stock === 0
                    ? <span className="inventory-status empty">Stok Habis</span>
                    : !product.is_active
                      ? <span className="inventory-status empty">Nonaktif</span>
                      : product.stock <= product.min_stock
                      ? <span className="inventory-status low"><AlertTriangle size={11} /> Stok Menipis</span>
                      : <span className="inventory-status safe">Stok Aman</span>}
                </td>
                <td>
                  <div className="inventory-row-actions">
                    {isOwner ? (
                      <>
                        <button
                          aria-label={`Edit ${product.name}`}
                          title={`Edit ${product.name}`}
                          type="button"
                          disabled={
                            deletingProductId !== null ||
                            updatingStatusProductId !== null
                          }
                          onClick={() => {
                            setActionError('')
                            setSaveNotice('')
                            setEditingProduct(product)
                          }}
                        ><Pencil size={13} /></button>
                        <button
                          className={`inventory-status-toggle ${product.is_active ? 'deactivate' : 'activate'}`}
                          type="button"
                          aria-label={`${product.is_active ? 'Nonaktifkan' : 'Aktifkan'} ${product.name}`}
                          disabled={
                            deletingProductId !== null ||
                            updatingStatusProductId !== null
                          }
                          aria-busy={updatingStatusProductId === product.id}
                          onClick={() => void toggleProductStatus(product)}
                        >
                          {updatingStatusProductId === product.id
                            ? 'Menyimpan...'
                            : product.is_active
                              ? 'Nonaktifkan'
                              : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus ${product.name}`}
                          title={`Hapus ${product.name}`}
                          disabled={
                            deletingProductId !== null ||
                            updatingStatusProductId !== null
                          }
                          aria-busy={deletingProductId === product.id}
                          onClick={() => void removeProduct(product)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    ) : (
                      <span title="Perubahan produk hanya tersedia untuk owner.">—</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {(!backendMode || (!loading && !error)) &&
              displayedProducts.length === 0 && (
              <tr><td className="inventory-empty" colSpan={8}>Produk tidak ditemukan.</td></tr>
            )}
          </tbody>
        </table>
        <footer className="inventory-pagination">
          <span>
            Menampilkan {displayedPagination.total === 0 ? 0 : (currentPage - 1) * displayedPagination.limit + 1}–{Math.min(currentPage * displayedPagination.limit, displayedPagination.total)} dari {displayedPagination.total} produk
          </span>
          <div>
            <button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
            <span>Halaman {currentPage} / {pageCount}</span>
            <button disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
          </div>
        </footer>
      </div>

    </div>
  )
}

export default ProductsPage
