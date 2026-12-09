import { getBackendApiUrl, getBackendAuthToken } from './authAdapters'

export type StoreProfileApiData = {
  id: string
  owner_name: string
  email: string
  role: 'owner' | 'cashier'
  store_name: string
  whatsapp_number: string | null
}

export type UpdateStoreProfileInput = {
  owner_name: string
  store_name: string
  whatsapp_number: string | null
}

export class ProfileApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ProfileApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
}

function isValidWhatsAppNumber(value: string): boolean {
  return value === '' || /^(?:08\d{8,13}|628\d{8,12})$/.test(value)
}

function isStoreProfileApiData(value: unknown): value is StoreProfileApiData {
  return (
    isRecord(value) &&
    isUuid(value.id) &&
    typeof value.owner_name === 'string' &&
    value.owner_name.trim().length > 0 &&
    value.owner_name.length <= 100 &&
    typeof value.email === 'string' &&
    (value.role === 'owner' || value.role === 'cashier') &&
    typeof value.store_name === 'string' &&
    value.store_name.trim().length > 0 &&
    value.store_name.length <= 100 &&
    (value.whatsapp_number === null ||
      (typeof value.whatsapp_number === 'string' &&
        isValidWhatsAppNumber(value.whatsapp_number)))
  )
}

function responseMessage(value: unknown): string {
  return isRecord(value) && typeof value.message === 'string'
    ? value.message
    : ''
}

function httpError(status: number, result: unknown): ProfileApiError {
  const serverMessage = responseMessage(result)

  switch (status) {
    case 400:
      return new ProfileApiError(
        serverMessage || 'Data profil tidak memenuhi validasi.',
        status,
      )
    case 401:
      return new ProfileApiError(
        serverMessage || 'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.',
        status,
      )
    case 403:
      return new ProfileApiError(
        serverMessage || 'Anda tidak memiliki akses untuk melakukan tindakan ini.',
        status,
      )
    case 404:
      return new ProfileApiError(
        serverMessage || 'Endpoint profil tidak ditemukan pada server.',
        status,
      )
    default:
      return new ProfileApiError(
        serverMessage ||
          (status >= 500
            ? 'Server profil sedang bermasalah. Silakan coba lagi nanti.'
            : `Permintaan profil gagal (HTTP ${status}).`),
        status,
      )
  }
}

function validateInput(input: UpdateStoreProfileInput): UpdateStoreProfileInput {
  const ownerName = input.owner_name.trim()
  const storeName = input.store_name.trim()
  const whatsappNumber = input.whatsapp_number?.trim() ?? ''

  if (!ownerName || ownerName.length > 100) {
    throw new ProfileApiError(
      'Nama pemilik wajib diisi dan maksimal 100 karakter.',
      400,
    )
  }
  if (!storeName || storeName.length > 100) {
    throw new ProfileApiError(
      'Nama warung wajib diisi dan maksimal 100 karakter.',
      400,
    )
  }
  if (!isValidWhatsAppNumber(whatsappNumber)) {
    throw new ProfileApiError(
      'Nomor WhatsApp harus diawali 08 atau 628 dan terdiri dari 10-15 digit.',
      400,
    )
  }

  return {
    owner_name: ownerName,
    store_name: storeName,
    whatsapp_number: whatsappNumber,
  }
}

async function request(
  method: 'GET' | 'PUT',
  body?: UpdateStoreProfileInput,
  signal?: AbortSignal,
): Promise<StoreProfileApiData> {
  const token = getBackendAuthToken()
  if (!token) {
    throw new ProfileApiError(
      'Sesi login tidak tersedia. Silakan masuk kembali.',
      401,
    )
  }

  const url = getBackendApiUrl('/profile')
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new ProfileApiError(
      'Tidak dapat terhubung ke server profil. Periksa koneksi lalu coba lagi.',
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) throw httpError(response.status, result)

  if (
    !isRecord(result) ||
    result.status !== 'success' ||
    typeof result.message !== 'string' ||
    !isStoreProfileApiData(result.data)
  ) {
    throw new ProfileApiError(
      'Format respons profil dari server tidak valid.',
    )
  }

  return result.data
}

export function fetchStoreProfile(
  signal?: AbortSignal,
): Promise<StoreProfileApiData> {
  return request('GET', undefined, signal)
}

export function updateStoreProfile(
  input: UpdateStoreProfileInput,
): Promise<StoreProfileApiData> {
  return request('PUT', validateInput(input))
}
