import { useState, type FormEvent } from 'react'
import {
  Archive,
  CirclePlus,
  Coffee,
  Folder,
  Pencil,
  Search,
  Shapes,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { formatRupiah, type Product } from '../data/products'
import type { SaleTransaction } from '../data/sales'
import type { ApiCategory } from '../services/productService'
import './CategoriesPage.css'

type CategoriesPageProps = {
  categories: string[]
  apiCategories: ApiCategory[]
  products: Product[]
  sales: SaleTransaction[]
  inactiveCategories: string[]
  backendMode: boolean
  canDeleteCategory: boolean
  loading: boolean
  loadError: string
  onCreateCategory: (name: string) => Promise<void>
  onUpdateCategory: (id: string, name: string) => Promise<void>
  onDeleteCategory: (id: string) => Promise<{
    categoriesRefreshed: boolean
    productsRefreshed: boolean
  }>
  onCategoriesChange: (categories: string[]) => void
  onProductsChange: (products: Product[]) => void
  onToggleCategory: (category: string) => void
  onRenameCategory: (previousName: string, nextName: string) => void
}

const iconPalette = [
  { className: 'green', Icon: Folder },
  { className: 'blue', Icon: Coffee },
  { className: 'orange', Icon: Shapes },
  { className: 'red', Icon: Archive },
  { className: 'purple', Icon: ShieldCheck },
]

function CategoriesPage({
  categories,
  apiCategories,
  products,
  sales,
  inactiveCategories,
  backendMode,
  canDeleteCategory,
  loading,
  loadError,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onCategoriesChange,
  onProductsChange,
  onToggleCategory,
  onRenameCategory,
}: CategoriesPageProps) {
  const [search, setSearch] = useState('')
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [categoryName, setCategoryName] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleteSuccess, setDeleteSuccess] = useState('')

  const categorySales = new Map<string, number>()
  if (!backendMode) {
    for (const sale of sales) {
      for (const line of sale.productLines) {
        const matchingProduct = products.find(
          (product) => product.id === line.productId,
        )
        const category = line.productCategory ?? matchingProduct?.category
        const unitPrice = line.unitPrice ?? matchingProduct?.price
        if (!category || unitPrice === undefined) continue
        categorySales.set(
          category,
          (categorySales.get(category) ?? 0) + unitPrice * line.quantity,
        )
      }
    }
  }

  const filteredCategories = categories.filter((category) =>
    category.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const categoryWithMostSales = backendMode
    ? 'Tidak tersedia'
    : categories.reduce(
        (best, category) =>
          (categorySales.get(category) ?? 0) > (categorySales.get(best) ?? 0)
            ? category
            : best,
        categories[0] ?? 'Belum ada kategori',
      )
  const categorizedProductCount = products.filter((product) =>
    categories.includes(product.category),
  ).length
  const activeCategoryCount = backendMode
    ? null
    : categories.filter(
        (category) => !inactiveCategories.includes(category),
      ).length

  function openAddDialog() {
    setSaveError('')
    setSaveSuccess('')
    setEditingCategory(null)
    setCategoryName('')
    setModalOpen(true)
  }

  function openEditDialog(category: string) {
    setSaveError('')
    setSaveSuccess('')
    setEditingCategory(category)
    setCategoryName(category)
    setModalOpen(true)
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return
    const normalized = categoryName.trim()
    if (!normalized) return

    if (backendMode) {
      setIsSaving(true)
      setSaveError('')
      setSaveSuccess('')

      try {
        if (editingCategory === null) {
          await onCreateCategory(normalized)
          setSaveSuccess('Kategori berhasil ditambahkan.')
        } else {
          const category = apiCategories.find(
            (item) => item.name === editingCategory,
          )
          if (!category) {
            throw new Error(
              'Kategori tidak ditemukan. Muat ulang daftar sebelum mengubahnya.',
            )
          }
          await onUpdateCategory(category.id, normalized)
          setSaveSuccess('Kategori berhasil diperbarui.')
        }
        setModalOpen(false)
      } catch (error) {
        setSaveError(
          error instanceof Error
            ? error.message
            : 'Kategori gagal disimpan. Silakan coba lagi.',
        )
      } finally {
        setIsSaving(false)
      }
      return
    }

    if (editingCategory === null) {
      if (categories.some((item) => item.toLowerCase() === normalized.toLowerCase())) {
        window.alert('Nama kategori tersebut sudah digunakan.')
        return
      }
      onCategoriesChange([...categories, normalized])
    } else {
      if (
        categories.some(
          (item) =>
            item !== editingCategory &&
            item.toLowerCase() === normalized.toLowerCase(),
        )
      ) {
        window.alert('Nama kategori tersebut sudah digunakan.')
        return
      }
      onCategoriesChange(
        categories.map((item) => item === editingCategory ? normalized : item),
      )
      onRenameCategory(editingCategory, normalized)
      onProductsChange(
        products.map((product) =>
          product.category === editingCategory
            ? { ...product, category: normalized }
            : product,
        ),
      )
    }
    setModalOpen(false)
  }

  async function removeCategory(categoryName: string) {
    if (
      !backendMode ||
      !canDeleteCategory ||
      deletingCategoryId !== null ||
      isSaving
    ) {
      return
    }

    const category = apiCategories.find((item) => item.name === categoryName)
    if (!category) {
      setDeleteError('Kategori tidak ditemukan. Muat ulang daftar kategori.')
      setDeleteSuccess('')
      return
    }

    if (
      !window.confirm(
        'Yakin ingin menghapus kategori ini? Produk yang menggunakan kategori ini akan menjadi tanpa kategori.',
      )
    ) {
      return
    }

    setDeletingCategoryId(category.id)
    setDeleteError('')
    setDeleteSuccess('')

    try {
      const refreshResult = await onDeleteCategory(category.id)
      const refreshFailures = [
        !refreshResult.categoriesRefreshed && 'daftar kategori',
        !refreshResult.productsRefreshed && 'daftar produk',
      ].filter(Boolean)

      if (refreshFailures.length > 0) {
        setDeleteError(
          `Kategori berhasil dihapus, tetapi ${refreshFailures.join(' dan ')} gagal diperbarui. Muat ulang halaman sebelum melanjutkan.`,
        )
      } else {
        setDeleteSuccess('Kategori berhasil dihapus.')
      }
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : 'Kategori gagal dihapus. Silakan coba lagi.',
      )
    } finally {
      setDeletingCategoryId(null)
    }
  }

  return (
    <main className="categories-page">
      <header className="categories-heading">
        <div>
          <span className="categories-eyebrow"><Shapes size={13} /> PENGELOMPOKAN BARANG</span>
          <h2>Kategori Produk</h2>
          <p>Kelola kategori dagangan warung agar pencarian di kasir cepat dan tertata rapi.</p>
        </div>
        <button className="category-add-button" onClick={openAddDialog}>
          <CirclePlus size={14} /> Tambah Kategori Baru
        </button>
      </header>

      {loadError && categories.length > 0 && (
        <p role="alert">{loadError}</p>
      )}
      {saveError && <p role="alert">{saveError}</p>}
      {saveSuccess && <p role="status">{saveSuccess}</p>}
      {deleteError && <p role="alert">{deleteError}</p>}
      {deleteSuccess && <p role="status">{deleteSuccess}</p>}
      {deletingCategoryId && (
        <p role="status" aria-live="polite">Menghapus kategori...</p>
      )}

      <section className="category-stats">
        <article>
          <span>Total Kategori</span>
          <strong>{categories.length}</strong>
          <small>
            <ShieldCheck size={10} /> {backendMode
              ? 'Status tidak disediakan backend'
              : `${activeCategoryCount} kategori aktif`}
          </small>
          <Folder className="category-stat-icon green" size={22} />
        </article>
        <article>
          <span>Total Produk Terkategori</span>
          <strong>{categorizedProductCount}</strong>
          <small>Rata-rata {categories.length ? Math.round(categorizedProductCount / categories.length) : 0} item / kategori</small>
          <Archive className="category-stat-icon blue" size={22} />
        </article>
        <article>
          <span>Kategori Terlaris Bulan Ini</span>
          <strong className="category-best-seller">{categoryWithMostSales}</strong>
          <small className="category-sales-note">
            {backendMode
              ? 'Statistik penjualan per kategori tidak disediakan backend.'
              : `${formatRupiah(categorySales.get(categoryWithMostSales) ?? 0)} dari transaksi tersimpan`}
          </small>
          <Shapes className="category-stat-icon orange" size={22} />
        </article>
      </section>

      <section className="category-table-card">
        <div className="category-toolbar">
          <label className="category-search">
            <Search size={14} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama kategori..."
            />
          </label>
          <span>Menampilkan {filteredCategories.length} kategori</span>
        </div>
        <div className="category-table-scroll">
          <table className="category-table">
            <thead>
              <tr>
                <th>NAMA KATEGORI</th>
                <th>CONTOH BARANG</th>
                <th>JUMLAH PRODUK</th>
                <th>PENJUALAN BULAN INI</th>
                <th>STATUS</th>
                <th>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {backendMode && loading ? (
                <tr><td colSpan={6} className="category-empty" role="status">Memuat kategori...</td></tr>
              ) : backendMode && loadError && categories.length === 0 ? (
                <tr><td colSpan={6} className="category-empty" role="alert">{loadError}</td></tr>
              ) : filteredCategories.map((category, index) => {
                const apiCategory = apiCategories.find(
                  (item) => item.name === category,
                )
                const groupProducts = products.filter(
                  (product) => product.category === category,
                )
                const { className, Icon } = iconPalette[index % iconPalette.length]
                return (
                  <tr key={category}>
                    <td>
                      <div className="category-name">
                        <span className={`category-icon ${className}`}><Icon size={15} /></span>
                        <strong>{category}</strong>
                      </div>
                    </td>
                    <td className="category-examples">
                      {groupProducts.length
                        ? groupProducts.slice(0, 4).map((product) => product.name).join(', ')
                        : 'Belum ada produk'}
                    </td>
                    <td><strong>{groupProducts.length} item</strong></td>
                    <td className="category-sales-value">
                      {backendMode
                        ? '—'
                        : formatRupiah(categorySales.get(category) ?? 0)}
                    </td>
                    <td>
                      <span
                        className={`category-active-badge ${!backendMode && inactiveCategories.includes(category) ? 'inactive' : ''}`}
                        title={backendMode ? 'Backend tidak menyediakan status kategori.' : undefined}
                      >
                        {backendMode
                          ? '—'
                          : inactiveCategories.includes(category)
                            ? 'Tidak Aktif'
                            : 'Aktif'}
                      </span>
                    </td>
                    <td>
                      <div className="category-actions">
                        <button aria-label={`Edit kategori ${category}`} title="Edit" onClick={() => openEditDialog(category)}><Pencil size={13} /></button>
                        <button
                          className={`category-status-toggle ${inactiveCategories.includes(category) ? 'activate' : 'deactivate'}`}
                          type="button"
                          disabled={backendMode}
                          title={backendMode ? 'Perubahan status kategori tidak didukung backend.' : undefined}
                          onClick={() => onToggleCategory(category)}
                        >
                          {backendMode
                            ? 'Tidak tersedia'
                            : inactiveCategories.includes(category)
                              ? 'Aktifkan'
                              : 'Nonaktifkan'}
                        </button>
                        {backendMode && canDeleteCategory && (
                          <button
                            type="button"
                            aria-label={
                              deletingCategoryId === apiCategory?.id
                                ? `Menghapus kategori ${category}`
                                : `Hapus kategori ${category}`
                            }
                            title={
                              deletingCategoryId === apiCategory?.id
                                ? 'Menghapus kategori...'
                                : 'Hapus kategori'
                            }
                            disabled={deletingCategoryId !== null || isSaving}
                            aria-busy={deletingCategoryId === apiCategory?.id}
                            onClick={() => void removeCategory(category)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filteredCategories.length === 0 &&
                !(
                  backendMode &&
                  (loading || (loadError && categories.length === 0))
                ) && (
                <tr><td colSpan={6} className="category-empty">Kategori tidak ditemukan.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div className="category-modal-backdrop" role="presentation">
          <form
            className="category-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            onSubmit={saveCategory}
          >
            <header>
              <div>
                <h3 id="category-modal-title">{editingCategory === null ? 'Tambah Kategori' : 'Edit Kategori'}</h3>
                <p>Kategori akan langsung tersedia saat menambah atau mengedit produk.</p>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setModalOpen(false)} disabled={isSaving}><X size={17} /></button>
            </header>
            <label>
              Nama Kategori
              <input
                autoFocus
                required
                maxLength={backendMode ? 100 : 40}
                disabled={isSaving}
                value={categoryName}
                onChange={(event) => setCategoryName(event.target.value)}
                placeholder="Contoh: Perlengkapan Rumah"
              />
            </label>
            <footer>
              <button type="button" className="category-cancel" onClick={() => setModalOpen(false)} disabled={isSaving}>Batal</button>
              <button type="submit" className="category-add-button" disabled={isSaving} aria-busy={isSaving}>
                {isSaving ? 'Menyimpan...' : editingCategory === null ? 'Tambah Kategori' : 'Simpan Perubahan'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </main>
  )
}

export default CategoriesPage
