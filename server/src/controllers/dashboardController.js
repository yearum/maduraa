import pool from '../config/db.js';
import { successResponse, errorResponse } from '../utils/responseHelper.js';

/**
 * GET /api/v1/dashboard/summary
 * Ringkasan dashboard:
 * - Omzet hari ini
 * - Omzet bulan ini
 * - Jumlah transaksi hari ini
 * - Estimasi keuntungan bulan ini
 * - Produk terlaris (top 5)
 * - Produk stok menipis (stok <= min_stock)
 */
export const getDashboardSummary = async (_req, res) => {
  try {
    const dateBounds = `WITH date_bounds AS (
      SELECT
        (DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') AS today_start,
        ((DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta') AS today_end,
        (DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') AS month_start,
        ((DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 month') AT TIME ZONE 'Asia/Jakarta') AS month_end
    )`;

    // Omzet hari ini
    const todayRevenue = await pool.query(
      `${dateBounds}
       SELECT COALESCE(SUM(t.total_amount), 0) AS revenue
       FROM transactions t CROSS JOIN date_bounds
       WHERE t.created_at >= today_start AND t.created_at < today_end`,
    );

    // Omzet bulan ini
    const monthRevenue = await pool.query(
      `${dateBounds}
       SELECT COALESCE(SUM(t.total_amount), 0) AS revenue
       FROM transactions t CROSS JOIN date_bounds
       WHERE t.created_at >= month_start AND t.created_at < month_end`,
    );

    // Jumlah transaksi hari ini
    const todayTransactions = await pool.query(
      `${dateBounds}
       SELECT COUNT(*) AS count
       FROM transactions t CROSS JOIN date_bounds
       WHERE t.created_at >= today_start AND t.created_at < today_end`,
    );

    // Estimasi keuntungan bulan ini
    // Keuntungan = SUM((selling_price - purchase_price) * quantity) per bulan
    const monthProfit = await pool.query(
      `${dateBounds}
       SELECT COALESCE(SUM((ti.price - p.purchase_price) * ti.quantity), 0) AS profit
       FROM transaction_items ti
       JOIN products p ON ti.product_id = p.id
       JOIN transactions t ON ti.transaction_id = t.id
       CROSS JOIN date_bounds
       WHERE t.created_at >= month_start AND t.created_at < month_end`,
    );

    // Produk terlaris (top 5 bulan ini)
    const topProducts = await pool.query(
      `${dateBounds}
       SELECT p.id, p.name, p.unit, SUM(ti.quantity) AS total_sold
       FROM transaction_items ti
       JOIN products p ON ti.product_id = p.id
       JOIN transactions t ON ti.transaction_id = t.id
       CROSS JOIN date_bounds
       WHERE t.created_at >= month_start AND t.created_at < month_end
       GROUP BY p.id, p.name, p.unit
       ORDER BY total_sold DESC
       LIMIT 5`,
    );

    // Produk stok menipis berdasarkan batas stok tiap produk.
    const lowStockProducts = await pool.query(
      `SELECT id, name, stock, min_stock, unit
             FROM products
             WHERE stock <= COALESCE(min_stock, 5)
               AND is_active = TRUE
             ORDER BY stock ASC
             LIMIT 10`,
    );

    return successResponse(res, 'Dashboard summary berhasil diambil', {
      today_revenue: parseFloat(todayRevenue.rows[0].revenue),
      month_revenue: parseFloat(monthRevenue.rows[0].revenue),
      today_transactions: parseInt(todayTransactions.rows[0].count),
      month_profit_estimate: parseFloat(monthProfit.rows[0].profit),
      top_products: topProducts.rows,
      low_stock_products: lowStockProducts.rows,
    });
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};

export const getDashboardStats = async (req, res) => {
  try {
    const threshold = Number(req.query.low_stock_threshold ?? 10);
    const result = await pool.query(
      `WITH date_bounds AS (
         SELECT
           (DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') AS today_start,
           ((DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta') AS today_end,
           (DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta') AS month_start,
           ((DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 month') AT TIME ZONE 'Asia/Jakarta') AS month_end
       )
       SELECT
         (SELECT COUNT(*)::int FROM products) AS total_products,
         COALESCE((SELECT SUM(stock)::int FROM products), 0)::int AS total_stock,
         COALESCE((SELECT SUM(stock * purchase_price)::float8 FROM products), 0)::float8 AS inventory_value,
         (SELECT COUNT(*)::int FROM products WHERE stock = 0) AS out_of_stock,
         (SELECT COUNT(*)::int FROM products WHERE stock > 0 AND stock <= $1) AS low_stock,
         (SELECT COUNT(*)::int FROM categories) AS total_categories,
         (SELECT COUNT(*)::int FROM transactions, date_bounds WHERE created_at >= today_start AND created_at < today_end) AS today_transactions,
         COALESCE((SELECT SUM(total_amount)::float8 FROM transactions, date_bounds WHERE created_at >= today_start AND created_at < today_end), 0)::float8 AS today_sales,
         (SELECT COUNT(*)::int FROM transactions, date_bounds WHERE created_at >= month_start AND created_at < month_end) AS month_transactions,
         COALESCE((SELECT SUM(total_amount)::float8 FROM transactions, date_bounds WHERE created_at >= month_start AND created_at < month_end), 0)::float8 AS month_sales`,
      [threshold],
    );

    return successResponse(res, 'Statistik dashboard berhasil diambil', result.rows[0]);
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};
