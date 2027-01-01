import pool from '../config/db.js';
import { errorResponse, successResponse } from '../utils/responseHelper.js';

export const getSalesReport = async (req, res) => {
  try {
    const { type, start_date, end_date } = req.query;
    let dateFilter = '';
    const params = [];
    const todayStart =
      "(DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')";
    const todayEnd =
      "((DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')";
    const monthStart =
      "(DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')";
    const monthEnd =
      "((DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 month') AT TIME ZONE 'Asia/Jakarta')";

    if (start_date && end_date) {
      dateFilter =
        "t.created_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Jakarta') AND t.created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')";
      params.push(start_date, end_date);
    } else {
      switch (type) {
        case 'daily':
          dateFilter = `t.created_at >= ${todayStart} AND t.created_at < ${todayEnd}`;
          break;
        case 'weekly':
          dateFilter = `t.created_at >= ((DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Jakarta') - INTERVAL '7 days') AT TIME ZONE 'Asia/Jakarta')`;
          break;
        case 'monthly':
        default:
          dateFilter = `t.created_at >= ${monthStart} AND t.created_at < ${monthEnd}`;
          break;
      }
    }

    const revenueResult = await pool.query(
      `SELECT COALESCE(SUM(t.total_amount), 0) AS total_revenue,
              COUNT(t.id) AS total_transactions
       FROM transactions t
       WHERE ${dateFilter}`,
      params,
    );

    const profitResult = await pool.query(
      `SELECT COALESCE(SUM((ti.price - p.purchase_price) * ti.quantity), 0) AS total_profit
       FROM transaction_items ti
       JOIN products p ON ti.product_id = p.id
       JOIN transactions t ON ti.transaction_id = t.id
       WHERE ${dateFilter}`,
      params,
    );

    const dailyBreakdown = await pool.query(
      `SELECT (t.created_at AT TIME ZONE 'Asia/Jakarta')::date AS date,
              COUNT(t.id) AS transactions,
              COALESCE(SUM(t.total_amount), 0) AS revenue
       FROM transactions t
       WHERE ${dateFilter}
       GROUP BY (t.created_at AT TIME ZONE 'Asia/Jakarta')::date
       ORDER BY date DESC`,
      params,
    );

    const topProducts = await pool.query(
      `SELECT p.id, p.name, p.unit,
              SUM(ti.quantity) AS total_sold,
              SUM(ti.subtotal) AS total_revenue
       FROM transaction_items ti
       JOIN products p ON ti.product_id = p.id
       JOIN transactions t ON ti.transaction_id = t.id
       WHERE ${dateFilter}
       GROUP BY p.id, p.name, p.unit
       ORDER BY total_sold DESC
       LIMIT 10`,
      params,
    );

    return successResponse(res, 'Laporan penjualan berhasil diambil', {
      period: type || 'custom',
      total_revenue: parseFloat(revenueResult.rows[0].total_revenue),
      total_transactions: parseInt(revenueResult.rows[0].total_transactions),
      total_profit_estimate: parseFloat(profitResult.rows[0].total_profit),
      daily_breakdown: dailyBreakdown.rows,
      top_products: topProducts.rows,
    });
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};
