/**
 * Middleware factory untuk validasi field yang wajib diisi
 * @param {string[]} requiredFields - Array nama field yang wajib
 */
export const validateRequired = (requiredFields) => {
  return (req, res, next) => {
    const missingFields = requiredFields.filter((field) => {
      const value = (req.body || {})[field];
      return (
        value === undefined || value === null || (typeof value === 'string' && value.trim() === '')
      );
    });

    if (missingFields.length > 0) {
      return res.status(400).json({
        status: 'error',
        message: `Field berikut wajib diisi: ${missingFields.join(', ')}`,
      });
    }

    next();
  };
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Middleware untuk validasi ID parameter berbentuk UUID
 */
export const validateIdParam = (req, res, next) => {
  const id = req.params.id;
  if (!uuidPattern.test(id)) {
    return res.status(400).json({
      status: 'error',
      message: 'ID tidak valid, harus berupa UUID',
    });
  }
  next();
};

export const authorizeRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ status: 'error', message: 'Akses tidak diizinkan' });
    }
    return next();
  };

export const validateLogin = (req, res, next) => {
  const body = req.body || {};
  const { email, password } = body;
  if (typeof email !== 'string' || !email.trim() || email.trim().length > 254) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Email harus valid maksimal 254 karakter' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ status: 'error', message: 'Format email tidak valid' });
  }
  if (typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Password wajib diisi dan maksimal 72 byte' });
  }
  body.email = email.trim();
  return next();
};

export const validatePagination = (req, res, next) => {
  for (const key of ['page', 'limit']) {
    if (
      req.query[key] !== undefined &&
      (typeof req.query[key] !== 'string' ||
        !/^\d+$/.test(req.query[key]) ||
        !Number.isSafeInteger(Number(req.query[key])) ||
        Number(req.query[key]) < 1)
    ) {
      return res
        .status(400)
        .json({ status: 'error', message: `${key} harus berupa bilangan positif` });
    }
  }
  if (Number(req.query.limit || 20) > 100) {
    return res.status(400).json({ status: 'error', message: 'limit maksimal 100' });
  }
  if (!Number.isSafeInteger((Number(req.query.page || 1) - 1) * Number(req.query.limit || 20))) {
    return res.status(400).json({ status: 'error', message: 'page harus berupa bilangan positif' });
  }
  return next();
};

export const validateProductQuery = (req, res, next) => {
  const { category_id: categoryId, search, status, low_stock: lowStock } = req.query;
  const hasStructuredSearch = Object.keys(req.query).some((key) => key.startsWith('search['));
  if (
    categoryId !== undefined &&
    (typeof categoryId !== 'string' || !uuidPattern.test(categoryId))
  ) {
    return res
      .status(400)
      .json({ status: 'error', message: 'category_id harus berupa UUID yang valid' });
  }
  if (
    hasStructuredSearch ||
    (search !== undefined && (typeof search !== 'string' || search.trim().length > 100))
  ) {
    return res
      .status(400)
      .json({ status: 'error', message: 'search harus berupa teks maksimal 100 karakter' });
  }
  if (status !== undefined && !['active', 'inactive'].includes(status)) {
    return res.status(400).json({ status: 'error', message: 'status harus active atau inactive' });
  }
  if (lowStock !== undefined && !['true', 'false'].includes(lowStock)) {
    return res
      .status(400)
      .json({ status: 'error', message: 'low_stock harus bernilai true atau false' });
  }
  return next();
};

export const validateLowStockThreshold = (req, res, next) => {
  const threshold = req.query.low_stock_threshold;
  if (
    threshold !== undefined &&
    (typeof threshold !== 'string' || !/^\d+$/.test(threshold) || Number(threshold) > 1000)
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'low_stock_threshold harus berupa bilangan bulat antara 0 dan 1000',
    });
  }
  return next();
};

export const validateProduct = (req, res, next) => {
  const body = req.body || {};
  if (
    body.name !== undefined &&
    (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 150)
  ) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Nama produk wajib berupa teks maksimal 150 karakter' });
  }
  if (typeof body.name === 'string') body.name = body.name.trim();
  if (body.unit !== undefined) {
    if (
      typeof body.unit !== 'string' ||
      body.unit.trim().length < 1 ||
      body.unit.trim().length > 20
    ) {
      return res
        .status(400)
        .json({ status: 'error', message: 'unit harus berupa teks 1-20 karakter' });
    }
    body.unit = body.unit.trim();
  }
  if (body.sku !== undefined && body.sku !== null) {
    if (typeof body.sku !== 'string' || body.sku.trim().length > 100) {
      return res.status(400).json({
        status: 'error',
        message: 'sku harus berupa teks maksimal 100 karakter atau null',
      });
    }
    body.sku = body.sku.trim() || null;
  }
  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    return res.status(400).json({ status: 'error', message: 'is_active harus berupa boolean' });
  }
  if (
    body.min_stock !== undefined &&
    (!Number.isInteger(body.min_stock) || body.min_stock < 0 || body.min_stock > 2147483647)
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'min_stock harus berupa bilangan bulat antara 0 dan 2147483647',
    });
  }
  if (body.image_url !== undefined && body.image_url !== null) {
    try {
      if (typeof body.image_url !== 'string') throw new Error('Invalid URL type');
      const imageUrl = new URL(body.image_url);
      if (!['http:', 'https:'].includes(imageUrl.protocol)) throw new Error('Invalid protocol');
    } catch {
      return res.status(400).json({
        status: 'error',
        message: 'image_url harus berupa URL http(s) yang valid atau null',
      });
    }
  }
  for (const key of ['selling_price', 'purchase_price']) {
    if (
      body[key] !== undefined &&
      (typeof body[key] !== 'number' || !Number.isFinite(body[key]) || body[key] < 0)
    ) {
      return res
        .status(400)
        .json({ status: 'error', message: `${key} harus berupa angka non-negatif` });
    }
  }
  if (
    body.stock !== undefined &&
    (typeof body.stock !== 'number' ||
      !Number.isInteger(body.stock) ||
      body.stock < 0 ||
      body.stock > 2147483647)
  ) {
    return res
      .status(400)
      .json({ status: 'error', message: 'stock harus berupa bilangan bulat non-negatif' });
  }
  if (body.category_id !== undefined && body.category_id !== null) {
    if (typeof body.category_id !== 'string' || !uuidPattern.test(body.category_id)) {
      return res
        .status(400)
        .json({ status: 'error', message: 'category_id harus berupa UUID yang valid' });
    }
  }
  return next();
};

export const validateCategory = (req, res, next) => {
  const body = req.body || {};
  const { name } = body;
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 100) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Nama kategori wajib berupa teks maksimal 100 karakter' });
  }
  body.name = name.trim();
  return next();
};

export const validateStoreProfile = (req, res, next) => {
  const body = req.body || {};
  for (const [field, label] of [
    ['owner_name', 'owner_name'],
    ['store_name', 'store_name'],
  ]) {
    if (typeof body[field] !== 'string' || !body[field].trim() || body[field].trim().length > 100) {
      return res.status(400).json({
        status: 'error',
        message: `${label} wajib berupa teks 1-100 karakter`,
      });
    }
    body[field] = body[field].trim();
  }

  if (body.whatsapp_number === undefined || body.whatsapp_number === null) {
    body.whatsapp_number = null;
  } else if (typeof body.whatsapp_number === 'string') {
    body.whatsapp_number = body.whatsapp_number.trim() || null;
    if (
      body.whatsapp_number !== null &&
      !/^(08[0-9]{8,13}|628[0-9]{8,12})$/.test(body.whatsapp_number)
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'whatsapp_number harus berformat 08 atau 628 dengan 10-15 digit',
      });
    }
  } else {
    return res.status(400).json({
      status: 'error',
      message: 'whatsapp_number harus berupa string, null, atau string kosong',
    });
  }
  return next();
};

export const validateTransaction = (req, res, next) => {
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Transaksi harus memiliki 1–100 item' });
  }
  if (
    items.some(
      (item) =>
        !item ||
        typeof item.product_id !== 'string' ||
        !uuidPattern.test(item.product_id) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 2147483647,
    )
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'Setiap item harus memiliki product_id UUID dan quantity bilangan bulat positif',
    });
  }
  return next();
};

export const validateReportQuery = (req, res, next) => {
  const { type, start_date: startDate, end_date: endDate } = req.query;
  const validDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  };
  if (type !== undefined && !['daily', 'weekly', 'monthly'].includes(type)) {
    return res
      .status(400)
      .json({ status: 'error', message: 'type harus daily, weekly, atau monthly' });
  }
  if (
    (startDate && !endDate) ||
    (!startDate && endDate) ||
    (startDate && (!validDate(startDate) || !validDate(endDate) || startDate > endDate))
  ) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Rentang tanggal laporan tidak valid' });
  }
  if (startDate && type) {
    return res
      .status(400)
      .json({ status: 'error', message: 'Gunakan type atau rentang tanggal, jangan keduanya' });
  }
  return next();
};
