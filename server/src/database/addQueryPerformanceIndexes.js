import pool from '../config/db.js';

const queryText = `
  CREATE INDEX IF NOT EXISTS idx_profiles_email_lower
    ON public.profiles (lower(email));

  CREATE INDEX IF NOT EXISTS idx_categories_name_lower
    ON public.categories (lower(name));

  CREATE INDEX IF NOT EXISTS idx_products_created_at_id_desc
    ON public.products (created_at DESC, id DESC);
`;

try {
  await pool.query(queryText);
  console.log('Indeks query performance berhasil dibuat atau sudah tersedia.');
} catch (error) {
  console.error('Gagal membuat indeks query performance:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
