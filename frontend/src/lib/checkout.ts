import type { CartItems, CheckoutAddress, CheckoutOrder } from '../types/eatersive';

export const ADDRESS_STORAGE_KEY = 'eatersive-checkout-address';
export const ORDER_STORAGE_KEY = 'eatersive-confirmation-order';

/** Panjang minimal alamat lengkap yang diterima saat checkout. */
export const ADDRESS_MIN_LENGTH = 20;

/** Outlet yang dipakai pelanggan saat memilih ambil sendiri. */
export const PICKUP_OUTLET = {
  name: 'EaterSive Shoes Surabaya',
  address: 'Jl. Gajah Mada Baru No. 135, Wonokromo, Surabaya',
  hours: 'Setiap hari, 08.00–20.00 WIB',
};

/**
 * Menyeragamkan nomor telepon Indonesia ke format +62.
 * "0812...", "62812...", dan "+62 812..." semuanya menjadi "+62812...".
 */
export function normalizePhoneNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';

  const local = digits.startsWith('62') ? digits.slice(2) : digits.replace(/^0+/, '');

  return local ? `+62${local}` : '';
}

/** Pesan kesalahan format alamat, atau string kosong jika alamat valid. */
export function validateCheckoutAddress(value: string): string {
  const address = value.trim();

  if (address.length === 0) {
    return 'Alamat lengkap wajib diisi.';
  }

  if (address.length < ADDRESS_MIN_LENGTH) {
    return `Alamat terlalu singkat (minimal ${ADDRESS_MIN_LENGTH} karakter). Tulis nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan, dan kota.`;
  }

  if (!/^(jl\.?|jalan)\s/i.test(address)) {
    return 'Awali alamat dengan "Jl." atau "Jalan", mis. "Jl. Melati No. 5, ...".';
  }

  if (!/\d/.test(address)) {
    return 'Sertakan nomor rumah atau bangunan pada alamat, mis. "Jl. Melati No. 5".';
  }

  if (!address.includes(',')) {
    return 'Lengkapi wilayah setelah nama jalan dan nomor, mis. "..., Kel. Sukamaju, Kec. Cibeunying, Bandung".';
  }

  return '';
}

/** Delivery hanya dilayani untuk alamat di area Surabaya. */
export function validateDeliveryArea(value: string): string {
  if (!/surabaya/i.test(value)) {
    return 'Delivery hanya tersedia untuk area Surabaya. Pilih "Ambil Sendiri" jika alamat Anda di luar Surabaya.';
  }

  return '';
}

/** Pesan kesalahan format nomor telepon, atau string kosong jika valid. */
export function validatePhoneNumber(value: string): string {
  if (!value.trim()) {
    return 'Nomor telepon wajib diisi.';
  }

  if (!/^\+62\d{8,13}$/.test(value.trim())) {
    return 'Nomor telepon harus diawali +62 dan berisi 8–13 digit setelahnya, mis. +6281234567890.';
  }

  return '';
}

export const currency = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatCurrency(value: number): string {
  return currency.format(value);
}

/** Parse parameter `items` dari URL checkout dengan validasi id dan jumlah. */
export function parseCartItems(rawItems: string | null): CartItems {
  if (!rawItems) return {};

  try {
    const parsed: unknown = JSON.parse(rawItems);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, number] =>
          typeof entry[0] === 'string' &&
          entry[0].length > 0 &&
          typeof entry[1] === 'number' &&
          Number.isInteger(entry[1]) &&
          entry[1] > 0 &&
          entry[1] <= 99,
      ),
    );
  } catch {
    return {};
  }
}

export function readCheckoutAddress(): Partial<CheckoutAddress> | null {
  try {
    const saved = window.localStorage.getItem(ADDRESS_STORAGE_KEY);
    if (!saved) return null;

    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const address: Partial<CheckoutAddress> = {};
    for (const key of ['address', 'recipient', 'phone', 'notes'] as const) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === 'string') address[key] = value;
    }

    return address;
  } catch {
    return null;
  }
}

export function saveCheckoutAddress(address: CheckoutAddress): void {
  window.localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(address));
}

export function createGroupCode(): string {
  const date = new Date();
  const stamp = `${String(date.getFullYear()).slice(2)}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();

  return `GRP-${stamp}-${random}`;
}

export function saveConfirmationOrder(order: CheckoutOrder): void {
  window.sessionStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(order));
}

export function readConfirmationOrder(): CheckoutOrder | null {
  try {
    const rawOrder = window.sessionStorage.getItem(ORDER_STORAGE_KEY);
    if (!rawOrder) return null;

    const parsed: unknown = JSON.parse(rawOrder);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const candidate = parsed as Partial<CheckoutOrder>;
    const items = Object.fromEntries(
      Object.entries(candidate.items ?? {}).filter(
        (entry): entry is [string, number] =>
          typeof entry[0] === 'string' &&
          entry[0].length > 0 &&
          typeof entry[1] === 'number' &&
          Number.isInteger(entry[1]) &&
          entry[1] > 0 &&
          entry[1] <= 99,
      ),
    );

    if (Object.keys(items).length === 0) return null;

    const address: CheckoutAddress = {
      address: '',
      recipient: '',
      phone: '',
      notes: '',
      ...(candidate.address && typeof candidate.address === 'object' ? candidate.address : {}),
    };
    const createdAt =
      typeof candidate.createdAt === 'string' && !Number.isNaN(Date.parse(candidate.createdAt))
        ? candidate.createdAt
        : new Date().toISOString();

    return {
      orderId: typeof candidate.orderId === 'string' ? candidate.orderId : 'ORD-DEMO',
      createdAt,
      address,
      items,
      paymentMethod:
        typeof candidate.paymentMethod === 'string'
          ? candidate.paymentMethod
          : 'QRIS / E-Wallet',
      orderIds: Array.isArray(candidate.orderIds)
        ? candidate.orderIds.filter((id): id is number => typeof id === 'number')
        : undefined,
      total: typeof candidate.total === 'number' ? candidate.total : undefined,
      status: typeof candidate.status === 'string' ? candidate.status : undefined,
      shippingMethod:
        candidate.shippingMethod === 'pickup' || candidate.shippingMethod === 'delivery'
          ? candidate.shippingMethod
          : undefined,
      groupCode: typeof candidate.groupCode === 'string' ? candidate.groupCode : undefined,
    };
  } catch {
    return null;
  }
}
