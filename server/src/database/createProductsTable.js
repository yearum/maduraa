import pool from '../config/db.js';

const queryText = `
  CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    purchase_price NUMERIC(12, 2) DEFAULT 0,
    selling_price NUMERIC(12, 2) DEFAULT 0,
    stock INTEGER DEFAULT 0,
    unit VARCHAR(20),
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Legacy Supabase columns; the API uses the normalized fields above.
    category VARCHAR(100) NOT NULL DEFAULT 'Umum',
    price NUMERIC(10, 2) NOT NULL DEFAULT 0,
    description TEXT,
    sku VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    min_stock INTEGER NOT NULL DEFAULT 5
  );

  ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

  ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS sku VARCHAR(100),
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS min_stock INTEGER NOT NULL DEFAULT 5;

  DO $$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'products_stock_nonnegative'
        AND conrelid = 'public.products'::regclass
    ) THEN
      ALTER TABLE public.products
        ADD CONSTRAINT products_stock_nonnegative CHECK (stock >= 0);
    END IF;
  END
  $$;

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

const createProductsTable = async () => {
  try {
    await pool.query(queryText);
    console.log('Tabel products dengan relasi categories berhasil disiapkan.');
  } catch (err) {
    console.error('Gagal membuat tabel products:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

createProductsTable();
