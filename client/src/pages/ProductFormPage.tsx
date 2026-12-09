import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import {
  ArrowLeft,
  Barcode,
  Check,
  CheckCircle2,
  CircleHelp,
  ImagePlus,
  Lightbulb,
  PackageCheck,
  Save,
  ScanLine,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import { formatRupiah } from '../data/products'
import type {
  ApiCategory,
  ApiProduct,
  CreateProductPayload,
} from '../services/productService'
import './ProductFormPage.css'

type ProductFormPageProps = {
  categories: ApiCategory[]
  categoriesError: string
  product?: ApiProduct
  onSave: (product: CreateProductPayload, image: File | null) => Promise<void>
  onCancel: () => void
}

const units = [
  { label: 'Pcs', value: 'pcs' },
  { label: 'Pcs / Bungkus', value: 'bungkus' },
  { label: 'Pouch Refill', value: 'pouch' },
  { label: 'Botol', value: 'botol' },
  { label: 'Sachet / Renceng', value: 'renceng' },
  { label: 'Dus / Karton', value: 'dus' },
  { label: 'Sak / Karung', value: 'sak' },
  { label: 'Kg (Kiloan)', value: 'kg' },
  { label: 'Liter', value: 'liter' },
  { label: 'Tabung', value: 'tabung' },
]

function ProductFormPage({
  categories,
  categoriesError,
  product,
  onSave,
  onCancel,
}: ProductFormPageProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const imagePreviewUrl = useRef('')
  const [name, setName] = useState(product?.name ?? '')
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '')
  const [sku, setSku] = useState(product?.sku ?? '')
  const [unit, setUnit] = useState(product?.unit ?? 'pcs')
  const [cost, setCost] = useState(
    product ? String(Number(product.purchase_price)) : '',
  )
  const [price, setPrice] = useState(
    product ? String(Number(product.selling_price)) : '',
  )
  const [stock, setStock] = useState(product ? String(product.stock) : '0')
  const [minStock, setMinStock] = useState(
    product ? String(product.min_stock) : '5',
  )
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState(product?.image_url ?? '')
  const [imageRemoved, setImageRemoved] = useState(false)
  const [posEnabled, setPosEnabled] = useState(product?.is_active ?? true)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const costValue = Number(cost) || 0
  const priceValue = Number(price) || 0
  const marginValue = priceValue > 0
    ? ((priceValue - costValue) / priceValue) * 100
    : 0
  const profitValue = priceValue - costValue

  useEffect(
    () => () => {
      if (imagePreviewUrl.current) URL.revokeObjectURL(imagePreviewUrl.current)
    },
    [],
  )

  function loadImage(file?: File) {
    if (!file) return
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      setFormError('Pilih file gambar dengan format JPG atau PNG.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Ukuran foto maksimal 2 MB.')
      return
    }
    if (imagePreviewUrl.current) URL.revokeObjectURL(imagePreviewUrl.current)
    imagePreviewUrl.current = URL.createObjectURL(file)
    setImagePreview(imagePreviewUrl.current)
    setImageFile(file)
    setImageRemoved(false)
    setFormError('')
  }

  function removeImage() {
    if (imagePreviewUrl.current) URL.revokeObjectURL(imagePreviewUrl.current)
    imagePreviewUrl.current = ''
    setImagePreview('')
    setImageFile(null)
    setImageRemoved(Boolean(product?.image_url))
  }

  function updateImage(event: ChangeEvent<HTMLInputElement>) {
    loadImage(event.target.files?.[0])
    event.currentTarget.value = ''
  }

  function dropImage(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    loadImage(event.dataTransfer.files[0])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const trimmedName = name.trim()
    const trimmedUnit = unit.trim()
    const trimmedSku = sku.trim()
    const sellingPrice = Number(price)
    const purchasePrice = cost.trim() ? Number(cost) : undefined
    const stockValue = stock.trim() ? Number(stock) : 0
    const minStockValue = minStock.trim() ? Number(minStock) : 5

    if (!trimmedName || trimmedName.length > 150) {
      setFormError('Nama produk wajib diisi.')
      return
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
      setFormError('Harga jual wajib berupa angka minimal 0.')
      return
    }
    if (
      purchasePrice !== undefined &&
      (!Number.isFinite(purchasePrice) || purchasePrice < 0)
    ) {
      setFormError('Harga modal harus berupa angka minimal 0.')
      return
    }
    if (!Number.isInteger(stockValue) || stockValue < 0) {
      setFormError('Stok harus berupa bilangan bulat minimal 0.')
      return
    }
    if (!Number.isInteger(minStockValue) || minStockValue < 0) {
      setFormError('Batas stok harus berupa bilangan bulat minimal 0.')
      return
    }
    if (!trimmedUnit || trimmedUnit.length > 20) {
      setFormError('Satuan wajib diisi dan maksimal 20 karakter.')
      return
    }
    if (trimmedSku.length > 100) {
      setFormError('SKU maksimal 100 karakter.')
      return
    }
    if (categoryId && !categories.some((category) => category.id === categoryId)) {
      setFormError('Pilih kategori yang tersedia dari daftar.')
      return
    }
    setFormError('')
    setSubmitting(true)
    void onSave(
      {
        name: trimmedName,
        selling_price: sellingPrice,
        ...(purchasePrice === undefined ? {} : { purchase_price: purchasePrice }),
        stock: stockValue,
        unit: trimmedUnit,
        image_url: product
          ? imageRemoved
            ? null
            : product.image_url
          : null,
        sku: trimmedSku || null,
        is_active: posEnabled,
        min_stock: minStockValue,
        category_id: categoryId || null,
      },
      imageFile,
    )
      .catch((error: unknown) => {
        setFormError(
          error instanceof Error
            ? error.message
            : 'Produk gagal disimpan. Silakan coba lagi.',
        )
      })
      .finally(() => setSubmitting(false))
  }

  function generateSku() {
    const generated = `MD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    setSku(generated)
  }

  return (
    <main className="product-form-page">
      <nav className="product-form-breadcrumb" aria-label="Breadcrumb">
        <button type="button" onClick={onCancel}>Manajemen Produk</button>
        <span>›</span>
        <strong>{product ? 'Edit Produk' : 'Tambah Produk Baru'}</strong>
      </nav>

      <form
        className="product-form"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting) {
            event.preventDefault()
            onCancel()
          } else if (
            event.key === 'Enter' &&
            (event.ctrlKey || event.metaKey) &&
            !submitting
          ) {
            event.preventDefault()
            event.currentTarget.requestSubmit()
          }
        }}
      >
        <header className="product-form-heading">
          <div className="product-form-title">
            <button className="product-back-button" type="button" aria-label="Kembali ke produk" onClick={onCancel} disabled={submitting}>
              <ArrowLeft size={17} />
            </button>
            <div>
            <h2>{product ? 'Edit Produk' : 'Tambah Produk Baru'}</h2>
              <p>
                {product
                  ? 'Perbarui rincian barang dagangan untuk etalase dan kasir toko.'
                  : 'Masukkan rincian informasi barang dagangan baru untuk etalase dan kasir toko.'}
              </p>
            </div>
          </div>
          <div className="product-form-top-actions">
            <button className="product-form-cancel" type="button" onClick={onCancel} disabled={submitting}><X size={13} /> Batal</button>
            <button className="product-form-save" type="submit" disabled={submitting}><CheckCircle2 size={14} /> {submitting ? 'Menyimpan...' : product ? 'Simpan Perubahan' : 'Simpan Produk'}</button>
          </div>
        </header>

        <div className="product-form-layout">
          <div className="product-form-main">
            <section className="product-form-card basic-product-card">
              <header className="product-section-title">
                <span><Barcode size={15} /></span>
                <strong>Informasi Dasar Produk</strong>
                <small>Langkah 1 dari 3</small>
              </header>

              <label className="product-form-field">
                <span>Nama Produk Lengkap <b>*</b></span>
                <input
                  required
                  autoFocus
                  maxLength={150}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Contoh: Minyak Goreng 2 Liter"
                />
                <small>Tuliskan merek, jenis, dan takaran/bobot agar kasir mudah membedakan.</small>
              </label>

              <div className="product-form-two-columns">
                <label className="product-form-field">
                  <span>Kategori Produk <small>Opsional</small></span>
                  <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                    <option value="">Tanpa kategori</option>
                    {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  {categoriesError && <small role="alert">{categoriesError}</small>}
                </label>

                <label className="product-form-field">
                  <span>Kode SKU <small>Opsional</small></span>
                  <div className="product-input-with-action">
                    <input
                      maxLength={100}
                      value={sku}
                      onChange={(event) => setSku(event.target.value)}
                      placeholder="Masukkan kode SKU"
                    />
                    <button
                      type="button"
                      disabled
                      title="Pemindaian barcode belum tersedia"
                    ><ScanLine size={13} /> Scan belum tersedia</button>
                  </div>
                  <button className="product-inline-link sku-generate" type="button" onClick={generateSku}><Sparkles size={10} /> Buat Otomatis</button>
                </label>
              </div>

              <fieldset className="product-units">
                <legend>Satuan Barang Terkecil (Dijual per)</legend>
                <div>
                  {units.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={unit === item.value ? 'selected' : ''}
                      onClick={() => setUnit(item.value)}
                    >
                      {unit === item.value && <Check size={11} />}{item.label}
                    </button>
                  ))}
                </div>
              </fieldset>

            </section>

            <section className="product-form-card price-product-card">
              <header className="product-section-title">
                <span className="price-icon"><CircleHelp size={15} /></span>
                <div><strong>Harga Jual &amp; Margin Keuntungan</strong><small>Kalkulator margin otomatis terhitung saat nominal diisi.</small></div>
                <small className="auto-margin"><span>●</span> Auto-Margin</small>
              </header>

              <div className="product-form-two-columns">
                <label className="product-form-field">
                  <span>Harga Modal Beli (Kulakan) <small>Opsional</small></span>
                  <div className="rupiah-input"><b>Rp</b><input type="number" min="0" step="any" value={cost} onChange={(event) => setCost(event.target.value)} /></div>
                  <small>Modal per 1 kemasan {unit.toLowerCase()}.</small>
                </label>
                <label className="product-form-field">
                  <span>Harga Jual Kasir <b>*</b></span>
                  <div className="rupiah-input sale-price"><b>Rp</b><input type="number" required min="0" step="any" value={price} onChange={(event) => setPrice(event.target.value)} /></div>
                  <small>Harga resmi yang dibayar oleh pembeli.</small>
                </label>
              </div>

              <div className={`product-profit-preview ${profitValue < 0 ? 'negative' : ''}`}>
                <span><TrendingUp size={18} /></span>
                <div><small>KEUNTUNGAN BERSIH / PCS</small><strong>{formatRupiah(profitValue)}</strong></div>
                <div className="product-margin-result"><small>Persentase Margin</small><strong>{marginValue.toFixed(1)}% <em>{marginValue >= 15 ? 'Sangat Sehat' : 'Perlu Diperhatikan'}</em></strong></div>
              </div>
            </section>

            <section className="product-form-card stock-product-card">
              <header className="product-section-title">
                <span><PackageCheck size={15} /></span>
                <strong>Manajemen Stok &amp; Peringatan Kulakan</strong>
                <small>Inventori Warung</small>
              </header>
              <div className="product-form-two-columns">
                <label className="product-form-field">
                  <span>Jumlah Stok Tersedia Saat Ini</span>
                  <div className="product-stock-input">
                    <input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} />
                    <span>{unit}</span>
                  </div>
                  <small>Sesuai hitungan fisik saat barang masuk warung.</small>
                </label>
                <label className="product-form-field">
                  <span>Batas Peringatan Stok Menipis <b className="warning-star">⚠</b></span>
                  <div className="product-stock-input">
                    <input type="number" min="0" step="1" value={minStock} onChange={(event) => setMinStock(event.target.value)} />
                    <button type="button" onClick={() => setMinStock('5')}>Atur 5</button>
                  </div>
                  <small>Munculkan badge orange jika tersisa {minStock || 0} {unit}.</small>
                </label>
              </div>
              <div className="product-pos-toggle">
                <div><strong>Status Penjualan Kasir</strong><small>Jika dimatikan, produk ini disimpan di database namun disembunyikan dari layar transaksi kasir harian.</small></div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={posEnabled}
                  aria-label="Status penjualan kasir"
                  className={posEnabled ? 'enabled' : ''}
                  onClick={() => setPosEnabled((enabled) => !enabled)}
                ><span /></button>
              </div>
            </section>

            {formError && <p className="product-form-error" role="alert">{formError}</p>}
          </div>

          <aside className="product-form-side">
            <section className="product-form-card product-photo-card">
              <header className="product-section-title"><span><ImagePlus size={15} /></span><strong>Foto Produk</strong></header>
              <div
                className="product-upload-area"
                role="button"
                tabIndex={0}
                aria-label="Pilih atau seret foto produk"
                onClick={() => fileInput.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    fileInput.current?.click()
                  }
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={dropImage}
              >
                {imagePreview ? <img src={imagePreview} alt="Pratinjau produk" /> : <ImagePlus size={35} />}
                {!imagePreview && <strong>Klik untuk Pilih Foto</strong>}
                <span>Seret foto barang kemasan dari laptop atau ambil via kamera smartphone.</span>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  capture="environment"
                  onChange={updateImage}
                />
              </div>
              <p className="product-image-help">ⓘ Maksimal ukuran file 2 MB (.jpg, .png). Jika tidak memiliki foto, kasir akan otomatis menampilkan ikon ilustrasi kategori sembako.</p>
              <div className="product-photo-actions">
                <button type="button" onClick={() => fileInput.current?.click()}><ImagePlus size={12} /> Pilih Berkas</button>
                {imagePreview && <button type="button" className="delete-photo" onClick={removeImage}><Trash2 size={12} /> Hapus</button>}
              </div>
            </section>

            <section className="product-form-card product-tips-card">
              <header><Lightbulb size={15} /><strong>Tips Sukses Warung Madura</strong></header>
              <p>"Pastikan selisih antara harga kulakan dan harga eceran kasir minimal 8% – 15% untuk produk sembako basah/kering guna mencukupi biaya operasional lampu penerangan 24 jam &amp; kebersihan toko."</p>
              <div className="product-keyboard-help">
                <strong>Pintasan Keyboard</strong><span>Cepat &amp; Praktis</span>
                <small>Simpan Cepat <b>Ctrl + Enter</b></small>
                <small>Batal &amp; Kembali <b>Esc</b></small>
              </div>
            </section>
          </aside>
        </div>

        <footer className="product-form-footer">
          <span><i /> {product ? 'Perubahan belum tersimpan.' : 'Data belum tersimpan.'} Pastikan harga modal &amp; harga kasir telah diverifikasi.</span>
          <div>
            <button type="button" onClick={onCancel} disabled={submitting}>Batal</button>
            <button type="submit" disabled={submitting}><Save size={13} /> {submitting ? 'Menyimpan...' : product ? 'Simpan Perubahan' : 'Simpan Produk Baru'}</button>
          </div>
        </footer>
      </form>
    </main>
  )
}

export default ProductFormPage
