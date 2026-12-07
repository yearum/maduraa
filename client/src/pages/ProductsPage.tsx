import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  CirclePlus,
  Download,
  PackageCheck,
  Pencil,
  Search,
  TrendingUp,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { formatRupiah } from '../data/products'
import ProductFormPage from './ProductFormPage'
import {
  createProduct,
  fetchCategories,
  fetchProducts,
  ProductApiError,
  uploadProductImage,
  type ApiCategory,
  type ApiProduct,
  type CreateProductPayload,
  type CreatedApiProduct,
  type ProductPagination,
} from '../services/productService'
import './ProductsPage.css'

type ProductsPageProps = {
  initialProductFormOpen?: boolean
}

const pendingProductNoticeKey = 'maduraa.products.pending-notice.v1'

function getErrorMessage(
  error: unknown,
  resource: 'produk' | 'kategori' = 'produk',
): string {
  if (error instanceof ProductApiError) return error.message
  return `Tidak dapat memuat data ${resource}. Silakan coba lagi.`
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function ProductsPage({ initialProductFormOpen = false }: ProductsPageProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const isOwner = user?.role === 'owner'
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [page, setPage] = useState(1)
  const [products, setProducts] = useState<ApiProduct[]>([])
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
  const requestKey = JSON.stringify([page, search, categoryId, refreshVersion])
  const loading =
    requestState.key !== requestKey || requestState.loading
  const error =
    requestState.key === requestKey ? requestState.error : ''
  const routeSaveNotice =
    isRecord(location.state) && typeof location.state.productSaveNotice === 'string'
      ? location.state.productSaveNotice
      : ''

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
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    void fetchProducts(
      { page, limit: pageSize, search, categoryId },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return
        setProducts(result.data)
        setPagination(result.pagination)
        setRequestState({ key: requestKey, loading: false, error: '' })
        if (!search && !categoryId) {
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
  }, [categoryId, page, refreshVersion, requestKey, search])

  const pageCount = Math.max(1, pagination.totalPages)
  const currentPage = Math.min(page, pageCount)

  async function saveNewProduct(
    payload: CreateProductPayload,
    image: File | null,
  ) {
    let createdProduct: CreatedApiProduct
    try {
      createdProduct = await createProduct(payload)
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
        await uploadProductImage(createdProduct.id, image)
      } catch (requestError) {
        if (requestError instanceof ProductApiError && requestError.status === 401) {
          window.sessionStorage.setItem(
            pendingProductNoticeKey,
            'Produk berhasil dibuat, tetapi gambar belum berhasil diunggah. Produk tetap tersimpan. Pesan ini akan tampil kembali di daftar produk setelah Anda login.',
          )
          await signOut()
          navigate('/login', { replace: true })
          return
        }
        imageWarning = requestError instanceof Error
          ? `Produk berhasil dibuat, tetapi foto gagal diunggah: ${requestError.message}`
          : 'Produk berhasil dibuat, tetapi foto gagal diunggah.'
      }
    }

    setSaveNotice(imageWarning || 'Produk berhasil ditambahkan.')
    setRefreshVersion((version) => version + 1)
    navigate('/dashboard/products', {
      replace: true,
      state: { productSaveNotice: imageWarning || 'Produk berhasil ditambahkan.' },
    })
  }

  if (initialProductFormOpen && isOwner) {
    return (
      <ProductFormPage
        categories={categories}
        categoriesError={categoriesError}
        onSave={saveNewProduct}
        onCancel={() => navigate('/dashboard/products')}
      />
    )
  }

  function exportProducts() {
    const rows = [
      ['SKU', 'Nama Produk', 'Kategori', 'Harga Beli', 'Harga Jual', 'Stok', 'Satuan'],
      ...products.map((product) => [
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

      <div className="inventory-stats">
        <article>
          <span>TOTAL ITEM PRODUK</span>
          <strong>{allProductsTotal ?? '—'}</strong>
          <small>{categoriesLoaded && !categoriesError ? categories.length : '—'} kategori</small>
          <PackageCheck size={22} />
        </article>
        <article className="critical">
          <span>STOK MENIPIS / KRITIS</span>
          <strong>—</strong>
          <small>Statistik produk belum tersedia</small>
          <AlertTriangle size={22} />
        </article>
        <article>
          <span>NILAI MODAL STOK</span>
          <strong>—</strong>
          <small>Statistik produk belum tersedia</small>
          <Banknote size={22} />
        </article>
        <article className="margin">
          <span>POTENSI MARGIN RATA-RATA</span>
          <strong>—</strong>
          <small>Statistik produk belum tersedia</small>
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
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter stok"
          value="Semua Stok"
          disabled
          title="Filter stok belum didukung API."
          onChange={() => undefined}
        >
          <option>Semua Stok</option>
          <option disabled>Stok Aman</option>
          <option disabled>Stok Menipis</option>
          <option disabled>Nonaktif</option>
        </select>
        <span className="inventory-result-count">
          Menampilkan {products.length} dari {pagination.total} produk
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
            {categoriesError && (
              <tr>
                <td className="inventory-empty" colSpan={8} role="alert">
                  {categoriesError}
                </td>
              </tr>
            )}
            {loading ? (
              <tr>
                <td className="inventory-empty" colSpan={8} role="status">
                  Memuat produk...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td className="inventory-empty" colSpan={8} role="alert">
                  {error}
                </td>
              </tr>
            ) : products.map((product) => (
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
                    <button
                      aria-label={`Edit ${product.name}`}
                      title="Edit belum tersedia."
                      type="button"
                      disabled
                    ><Pencil size={13} /></button>
                    <button
                      className={`inventory-status-toggle ${product.is_active ? 'deactivate' : 'activate'}`}
                      type="button"
                      aria-label={`${product.is_active ? 'Nonaktifkan' : 'Aktifkan'} ${product.name}`}
                      disabled
                      title="Pengubahan status belum tersedia."
                    >
                      {product.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && !error && products.length === 0 && (
              <tr><td className="inventory-empty" colSpan={8}>Produk tidak ditemukan.</td></tr>
            )}
          </tbody>
        </table>
        <footer className="inventory-pagination">
          <span>
            Menampilkan {pagination.total === 0 ? 0 : (currentPage - 1) * pagination.limit + 1}–{Math.min(currentPage * pagination.limit, pagination.total)} dari {pagination.total} produk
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
