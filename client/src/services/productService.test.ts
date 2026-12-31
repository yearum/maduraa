import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProductApiError, updateProduct } from './productService'

const { getBackendApiUrl, getBackendAuthToken } = vi.hoisted(() => ({
  getBackendApiUrl: vi.fn((path: string) => `https://api.example.test${path}`),
  getBackendAuthToken: vi.fn(() => 'test-token'),
}))

vi.mock('./authAdapters', () => ({
  getBackendApiUrl,
  getBackendAuthToken,
}))

const payload = {
  name: 'Beras Ramos',
  selling_price: 75000,
  purchase_price: 68000,
  stock: 25,
  unit: 'sak',
  sku: 'BR-RM-05',
  is_active: true,
  min_stock: 10,
  category_id: 'category-id',
}

describe('updateProduct', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends the edited product to the backend update endpoint', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ status: 'success' }), { status: 200 }),
      )

    await updateProduct('product/id', payload)

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/products/product%2Fid',
      {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
    )
  })

  it('surfaces backend errors instead of reporting a successful edit', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Produk tidak ditemukan' }), {
        status: 404,
      }),
    )

    await expect(updateProduct('missing', payload)).rejects.toMatchObject({
      name: 'ProductApiError',
      status: 404,
    } satisfies Partial<ProductApiError>)
  })
})
