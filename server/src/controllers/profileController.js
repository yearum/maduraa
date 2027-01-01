import pool from '../config/db.js';
import { successResponse, errorResponse } from '../utils/responseHelper.js';

export const getStoreProfile = async (req, res) => {
  try {
    const profileResult = await pool.query(
      `SELECT id, name AS owner_name, email, role, store_name, whatsapp_number
       FROM public.profiles WHERE id = $1`,
      [req.user.id],
    );
    if (profileResult.rows.length === 0) {
      return errorResponse(res, 'Profil pengguna tidak ditemukan', 404);
    }

    const profile = profileResult.rows[0];
    if (profile.role === 'cashier') {
      const ownerResult = await pool.query(
        `SELECT store_name, whatsapp_number
         FROM public.profiles
         WHERE role = 'owner'
         ORDER BY created_at ASC
         LIMIT 1`,
      );
      if (ownerResult.rows.length === 0) {
        return errorResponse(res, 'Profil owner warung tidak ditemukan', 404);
      }
      profile.store_name = ownerResult.rows[0].store_name;
      profile.whatsapp_number = ownerResult.rows[0].whatsapp_number;
    }

    return successResponse(res, 'Profil warung berhasil diambil', profile);
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};

export const updateStoreProfile = async (req, res) => {
  try {
    const { owner_name: ownerName, store_name: storeName, whatsapp_number: whatsappNumber } =
      req.body;
    const result = await pool.query(
      `UPDATE public.profiles
       SET name = $1, store_name = $2, whatsapp_number = $3
       WHERE id = $4
       RETURNING id, name AS owner_name, email, role, store_name, whatsapp_number`,
      [ownerName, storeName, whatsappNumber, req.user.id],
    );
    if (result.rows.length === 0) {
      return errorResponse(res, 'Profil owner tidak ditemukan', 404);
    }
    return successResponse(res, 'Profil warung berhasil diperbarui', result.rows[0]);
  } catch (error) {
    return errorResponse(res, error.message, 500, error);
  }
};
