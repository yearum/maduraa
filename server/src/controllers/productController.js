import pool from '../config/db.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/responseHelper.js';
import { fileTypeFromBuffer } from 'file-type';
import { productImageStorage } from '../services/productImageStorage.js';

const supportedImageTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export const getProductStats = async (_req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT
        (SELECT COUNT(*)::int FROM products) AS total_products,
        (SELECT COUNT(*)::int FROM products WHERE stock > 0 AND stock <= min_stock) AS low_stock_count,
        (SELECT COUNT(*)::int FROM products WHERE stock = $1) AS out_of_stock_count,
        COALESCE((SELECT SUM(stock * purchase_price)::float8 FROM products), 0)::float8 AS inventory_value,
        COALESCE((
          SELECT ROUND(AVG((selling_price - purchase_price) / selling_price * 100), 2)::float8
          FROM products
          WHERE selling_price > 0
        ), 0)::float8 AS average_margin
    `,
      [0],
    );

    return successResponse(res, 'Statistik produk berhasil diambil', result.rows[0]);
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};

// GET /api/v1/products — Daftar produk (dengan pagination & search)
export const getProducts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = req.query.category_id || null;

    let whereClause = 'WHERE 1=1';
    const params = [];
    let paramIndex = 1;

    if (search) {
      whereClause += ` AND (p.name ILIKE $${paramIndex} ESCAPE E'\\\\'
        OR p.sku ILIKE $${paramIndex} ESCAPE E'\\\\'
        OR c.name ILIKE $${paramIndex} ESCAPE E'\\\\')`;
      params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
      paramIndex++;
    }

    if (categoryId) {
      whereClause += ` AND p.category_id = $${paramIndex}`;
      params.push(categoryId);
      paramIndex++;
    }

    if (req.query.status !== undefined) {
      whereClause += ` AND p.is_active = $${paramIndex}`;
      params.push(req.query.status === 'active');
      paramIndex++;
    }

    if (req.query.low_stock !== undefined) {
      whereClause +=
        req.query.low_stock === 'true'
          ? ' AND p.stock > 0 AND p.stock <= p.min_stock'
          : ' AND NOT COALESCE((p.stock > 0 AND p.stock <= p.min_stock), FALSE)';
    }

    const fromClause = `FROM products p LEFT JOIN categories c ON p.category_id = c.id ${whereClause}`;
    const countQuery = `SELECT COUNT(*) AS total ${fromClause}`;
    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0].total);

    const query = `
      SELECT p.*, c.name AS category_name,
        COALESCE((p.stock > 0 AND p.stock <= p.min_stock), FALSE) AS is_low_stock
      ${fromClause}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    return paginatedResponse(
      res,
      'Daftar produk berhasil diambil',
      result.rows,
      page,
      limit,
      total,
    );
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};

// GET /api/v1/products/:id — Detail produk
export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT p.*, c.name AS category_name,
                COALESCE((p.stock > 0 AND p.stock <= p.min_stock), FALSE) AS is_low_stock
             FROM products p
             LEFT JOIN categories c ON p.category_id = c.id
             WHERE p.id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return errorResponse(res, 'Produk tidak ditemukan', 404);
    }

    return successResponse(res, 'Detail produk berhasil diambil', result.rows[0]);
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};

// POST /api/v1/products — Tambah produk baru
export const createProduct = async (req, res) => {
  try {
    const {
      category_id,
      name,
      purchase_price,
      selling_price,
      stock,
      unit,
      image_url,
      sku,
      is_active,
      min_stock,
    } = req.body;

    const result = await pool.query(
      `INSERT INTO products (category_id, name, purchase_price, selling_price, stock, unit, image_url, sku, is_active, min_stock)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        category_id || null,
        name,
        purchase_price ?? 0,
        selling_price ?? 0,
        stock ?? 0,
        unit || 'pcs',
        image_url || null,
        sku ?? null,
        is_active ?? true,
        min_stock ?? 5,
      ],
    );

    return successResponse(res, 'Produk berhasil ditambahkan', result.rows[0], 201);
  } catch (error) {
    if (error.code === '23505') return errorResponse(res, 'SKU sudah digunakan', 409);
    if (error.code === '23503') return errorResponse(res, 'Kategori tidak ditemukan', 400);
    return errorResponse(res, error.message, 500, error);
  }
};

// PUT /api/v1/products/:id — Update produk
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const fields = {
      category_id: req.body.category_id,
      name: req.body.name,
      purchase_price: req.body.purchase_price,
      selling_price: req.body.selling_price,
      stock: req.body.stock,
      unit: req.body.unit,
      image_url: req.body.image_url,
      sku: req.body.sku,
      is_active: req.body.is_active,
      min_stock: req.body.min_stock,
    };

    const columnNames = Object.keys(fields).filter((key) => fields[key] !== undefined);
    if (columnNames.length === 0) {
      return errorResponse(res, 'Minimal satu field produk harus dikirim', 400);
    }

    const values = columnNames.map((key) => fields[key]);
    const assignments = columnNames.map((key, index) => `${key} = $${index + 1}`);
    values.push(id);
    const result = await pool.query(
      `UPDATE products SET ${assignments.join(', ')}, updated_at = NOW()
             WHERE id = $${values.length} RETURNING *`,
      values,
    );

    if (result.rows.length === 0) {
      return errorResponse(res, 'Produk tidak ditemukan', 404);
    }

    return successResponse(res, 'Produk berhasil diupdate', result.rows[0]);
  } catch (error) {
    if (error.code === '23505') return errorResponse(res, 'SKU sudah digunakan', 409);
    if (error.code === '23503') return errorResponse(res, 'Kategori tidak ditemukan', 400);
    return errorResponse(res, error.message, 500, error);
  }
};

// DELETE /api/v1/products/:id — Hapus produk
export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return errorResponse(res, 'Produk tidak ditemukan', 404);
    }

    return successResponse(res, 'Produk berhasil dihapus');
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};

// POST /api/v1/products/:id/image — Unggah gambar produk ke cloud storage
export const uploadProductImage = async (req, res) => {
  if (!req.file) {
    return errorResponse(res, 'File gambar wajib diunggah', 400);
  }

  let detectedType;
  try {
    detectedType = await fileTypeFromBuffer(req.file.buffer);
  } catch {
    return errorResponse(res, 'Tipe file gambar tidak dapat dikenali', 400);
  }

  const extension = detectedType && supportedImageTypes[detectedType.mime];
  if (!extension) {
    return errorResponse(res, 'Tipe file harus JPG atau PNG', 400);
  }

  let existingProduct;
  try {
    existingProduct = await pool.query('SELECT id, image_url FROM products WHERE id = $1', [
      req.params.id,
    ]);
  } catch {
    return errorResponse(res, 'Gagal memproses gambar produk');
  }
  if (existingProduct.rows.length === 0) {
    return errorResponse(res, 'Produk tidak ditemukan', 404);
  }

  let uploadedImage;
  try {
    uploadedImage = await productImageStorage.upload({
      buffer: req.file.buffer,
      contentType: detectedType.mime,
      extension,
    });
  } catch {
    return errorResponse(res, 'Layanan penyimpanan gambar tidak tersedia', 502);
  }

  let updatedProduct;
  try {
    const result = await pool.query(
      'UPDATE products SET image_url = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [uploadedImage.publicUrl, req.params.id],
    );
    if (result.rows.length === 0) {
      try {
        await productImageStorage.remove(uploadedImage.path);
      } catch {
        console.error('Failed to remove newly uploaded product image after missing product');
      }
      return errorResponse(res, 'Produk tidak ditemukan', 404);
    }
    updatedProduct = result.rows[0];
  } catch {
    try {
      await productImageStorage.remove(uploadedImage.path);
    } catch {
      console.error('Failed to remove newly uploaded product image after database failure');
    }
    return errorResponse(res, 'Gagal menyimpan gambar produk');
  }

  const previousImageUrl = existingProduct.rows[0].image_url;
  if (previousImageUrl) {
    try {
      await productImageStorage.removeByPublicUrl(previousImageUrl);
    } catch {
      console.error('Failed to remove previous product image from storage');
    }
  }

  return successResponse(res, 'Gambar produk berhasil diunggah', updatedProduct);
};
