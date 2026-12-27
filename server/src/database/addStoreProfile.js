import pool from '../config/db.js';

const query = `
  ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS store_name VARCHAR(100) DEFAULT 'Warung Maduraa',
    ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(20);
`;

try {
  await pool.query(query);
  console.log('Kolom profil warung berhasil ditambahkan atau sudah tersedia.');
} catch (error) {
  console.error('Gagal menambahkan kolom profil warung:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
