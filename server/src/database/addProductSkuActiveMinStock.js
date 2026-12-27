import pool from '../config/db.js';

const addProductSkuActiveMinStock = async () => {
  const queryText = `
    ALTER TABLE public.products
      ADD COLUMN IF NOT EXISTS sku VARCHAR(100),
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS min_stock INTEGER NOT NULL DEFAULT 5;

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'products_min_stock_nonnegative'
          AND conrelid = 'public.products'::regclass
      ) THEN
        ALTER TABLE public.products
          ADD CONSTRAINT products_min_stock_nonnegative CHECK (min_stock >= 0);
      END IF;
    END
    $$;

    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku_lower_unique
      ON public.products (lower(sku)) WHERE sku IS NOT NULL;
  `;

  try {
    await pool.query(queryText);
    console.log('Kolom SKU, status aktif, dan stok minimum produk berhasil ditambahkan.');
  } catch (err) {
    console.error('Gagal menambahkan kolom manajemen produk:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

addProductSkuActiveMinStock();
