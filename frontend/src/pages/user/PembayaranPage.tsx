import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import UserHeader from '../../components/user/UserHeader';
import useAuth from '../../auth/useAuth';
import { getApiErrorMessage, apiClient } from '../../api/client';
import {
  createOrder,
  uploadOrderPhotos,
  verifyOrderPayment,
  PHOTO_SIDES,
  PHOTO_SIDE_LABELS,
  SHIPPING_METHOD_LABELS,
  type PhotoSide,
} from '../../api/orders';
import type { ApiResponse } from '../../types/api';
import { loadMidtransSnap } from '../../lib/midtrans/snap';

import { useCatalog } from '../../lib/catalog-store';
import {
  createGroupCode,
  formatCurrency,
  normalizePhoneNumber,
  parseCartItems,
  PICKUP_OUTLET,
  readCheckoutAddress,
  saveCheckoutAddress,
  saveConfirmationOrder,
  validateCheckoutAddress,
  validateDeliveryArea,
  validatePhoneNumber,
} from '../../lib/checkout';
import type { CheckoutAddress, ShippingMethod } from '../../types/eatersive';
import '../../styles/pembayaran.css';

const EMPTY_ADDRESS: CheckoutAddress = {
  address: '',
  recipient: '',
  phone: '',
  notes: '',
};

const MAX_PHOTO_SIZE = 4 * 1024 * 1024;

interface MidtransCharge {
  token: string;
  client_key: string;
  snap_js_url: string;
}

export default function PembayaranPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuth();
  const { services } = useCatalog();
  const formRef = useRef<HTMLFormElement>(null);
  const previewUrls = useRef<string[]>([]);
  const [savedAddressState] = useState(() => {
    const saved = readCheckoutAddress();
    const nextAddress = { ...EMPTY_ADDRESS, ...saved };
    nextAddress.phone = normalizePhoneNumber(nextAddress.phone);
    return { saved, address: nextAddress };
  });
  const [address, setAddress] = useState<CheckoutAddress>(savedAddressState.address);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod | null>(null);
  const [shippingMessage, setShippingMessage] = useState('');
  const [addressSaved, setAddressSaved] = useState(false);
  const paymentMethod = 'qris' as const;
  const [addressMessage, setAddressMessage] = useState(
    savedAddressState.saved ? 'Alamat tersimpan di perangkat ini.' : '',
  );
  const [addressMessageError, setAddressMessageError] = useState(false);
  const [bookingMessage, setBookingMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [photos, setPhotos] = useState<Partial<Record<PhotoSide, File>>>({});
  const [previews, setPreviews] = useState<Partial<Record<PhotoSide, string>>>({});

  const uploadedPhotoCount = PHOTO_SIDES.filter((side) => photos[side]).length;
  const missingPhotoSides = PHOTO_SIDES.filter((side) => !photos[side]).map(
    (side) => PHOTO_SIDE_LABELS[side],
  );

  const items = useMemo(
    () => parseCartItems(new URLSearchParams(location.search).get('items')),
    [location.search],
  );

  const serviceById = useMemo(
    () => Object.fromEntries(services.map((service) => [service.id, service])),
    [services],
  );

  const orderItems = useMemo(
    () =>
      Object.entries(items).flatMap(([id, quantity]) => {
        const service = serviceById[id];
        return service ? [{ service, quantity }] : [];
      }),
    [items, serviceById],
  );

  const subtotal = orderItems.reduce(
    (sum, item) => sum + Math.round(item.service.price * item.quantity),
    0,
  );

  const discountPercent = session?.isMember ? session.discountPercent : 0;
  const discount = orderItems.reduce(
    (sum, item) =>
      sum +
      Math.round(
        (Math.round(item.service.price * item.quantity) * discountPercent) / 100,
      ),
    0,
  );
  const total = Math.max(0, subtotal - discount);

  useEffect(() => {
    document.title = 'Pembayaran — EaterSive';
  }, []);

  useEffect(() => {
    if (!confirmOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !pending) setConfirmOpen(false);
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmOpen, pending]);

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  function updateAddress(field: keyof CheckoutAddress, value: string) {
    setAddress((current) => ({ ...current, [field]: value }));
    setAddressSaved(false);
    setAddressMessage('');
    setAddressMessageError(false);
    setBookingMessage('');
  }

  function handleShippingMethodChange(method: ShippingMethod) {
    setShippingMethod(method);
    setShippingMessage('');
    setBookingMessage('');

    const invalid = checkAddressForm(address, method);
    const hasSavedData = Boolean(savedAddressState.saved);
    setAddressSaved(hasSavedData && !invalid);
    setAddressMessageError(hasSavedData && Boolean(invalid));
    setAddressMessage(
      hasSavedData && !invalid
        ? 'Data pemesan tersimpan di perangkat ini.'
        : (invalid?.message ?? ''),
    );
  }

  /** Mengembalikan field pertama yang formatnya belum benar. */
  function checkAddressForm(
    data: CheckoutAddress,
    method: ShippingMethod,
  ): {
    field: 'address' | 'phone';
    message: string;
  } | null {
    if (method === 'delivery') {
      const addressError = validateCheckoutAddress(data.address);
      if (addressError) return { field: 'address', message: addressError };

      const areaError = validateDeliveryArea(data.address);
      if (areaError) return { field: 'address', message: areaError };
    }

    const phoneError = validatePhoneNumber(data.phone);
    if (phoneError) return { field: 'phone', message: phoneError };

    return null;
  }

  function handleSaveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formRef.current?.reportValidity()) return;
    if (!shippingMethod) {
      setAddressSaved(false);
      setAddressMessageError(true);
      setAddressMessage('Pilih metode pengiriman terlebih dahulu.');
      return;
    }

    const nextAddress = { ...address, phone: normalizePhoneNumber(address.phone) };
    setAddress(nextAddress);

    const invalid = checkAddressForm(nextAddress, shippingMethod);
    if (invalid) {
      setAddressSaved(false);
      setAddressMessageError(true);
      setAddressMessage(invalid.message);
      formRef.current?.querySelector<HTMLInputElement>(`[name="${invalid.field}"]`)?.focus();
      return;
    }

    try {
      saveCheckoutAddress(nextAddress);
      setAddressSaved(true);
      setAddressMessageError(false);
      setAddressMessage('Data pemesan berhasil disimpan di perangkat ini.');
    } catch (error) {
      console.error('Tidak dapat menyimpan alamat:', error);
      setAddressSaved(true);
      setAddressMessageError(false);
      setAddressMessage(
        'Data pemesan disimpan sementara untuk demo ini, tetapi tidak dapat disimpan di perangkat.',
      );
    }
    setBookingMessage('');
  }

  function handlePhotoChange(side: PhotoSide, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setBookingMessage('Foto barang harus berformat JPG, PNG, atau WebP.');
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setBookingMessage('Ukuran setiap foto maksimal 4 MB.');
      return;
    }

    if (previews[side]) {
      URL.revokeObjectURL(previews[side]);
      previewUrls.current = previewUrls.current.filter((url) => url !== previews[side]);
    }

    const url = URL.createObjectURL(file);
    previewUrls.current.push(url);
    setPhotos((current) => ({ ...current, [side]: file }));
    setPreviews((current) => ({ ...current, [side]: url }));
    setBookingMessage('');
  }

  function removePhoto(side: PhotoSide) {
    if (previews[side]) {
      URL.revokeObjectURL(previews[side]);
      previewUrls.current = previewUrls.current.filter((url) => url !== previews[side]);
    }

    setPhotos((current) => {
      const next = { ...current };
      delete next[side];
      return next;
    });
    setPreviews((current) => {
      const next = { ...current };
      delete next[side];
      return next;
    });
  }

  async function handleBooking() {
    if (pending) return;

    const method = shippingMethod;
    if (!method) {
      setShippingMessage('Pilih salah satu metode pengiriman sebelum melanjutkan.');
      setBookingMessage('Pilih salah satu metode pengiriman sebelum melanjutkan.');
      document
        .getElementById('metode-pengiriman')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!formRef.current?.reportValidity()) {
      formRef.current?.querySelector<HTMLElement>(':invalid')?.focus();
      setBookingMessage('Lengkapi dan simpan data pemesan sebelum melanjutkan.');
      return;
    }

    const nextAddress = { ...address, phone: normalizePhoneNumber(address.phone) };
    if (nextAddress.phone !== address.phone) setAddress(nextAddress);

    const invalidAddress = checkAddressForm(nextAddress, method);
    if (invalidAddress) {
      setAddressSaved(false);
      setAddressMessageError(true);
      setAddressMessage(invalidAddress.message);
      setBookingMessage(invalidAddress.message);
      formRef.current?.querySelector<HTMLInputElement>(`[name="${invalidAddress.field}"]`)?.focus();
      return;
    }

    if (!addressSaved) {
      setBookingMessage('Simpan data pemesan terlebih dahulu sebelum membuat booking.');
      return;
    }

    if (orderItems.length === 0) {
      setBookingMessage('Layanan belum termuat. Muat ulang halaman lalu coba lagi.');
      return;
    }

    if (!session) {
      setBookingMessage('Silakan masuk terlebih dahulu agar pesanan tersimpan di akun Anda.');
      navigate('/login', { state: { from: '/pembayaran' } });
      return;
    }

    if (missingPhotoSides.length > 0) {
      setBookingMessage(
        `Foto sepatu wajib lengkap 4 sisi sebelum booking. Masih kurang: ${missingPhotoSides.join(
          ', ',
        )}. Foto kondisi awal dipakai petugas sebagai bukti agar sepatu ditangani sesuai kondisi dan menghindari kesalahpahaman.`,
      );
      document
        .getElementById('foto-sepatu')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setBookingMessage('');
    setConfirmOpen(true);
  }

  async function confirmBooking() {
    if (pending) return;

    const method = shippingMethod;
    if (!method) {
      setBookingMessage('Pilih salah satu metode pengiriman sebelum melanjutkan.');
      return;
    }

    setConfirmOpen(false);
    setPending(true);
    setBookingMessage('');

    try {
      const created = [];
      const groupCode = createGroupCode();

      for (const [id, quantity] of Object.entries(items)) {
        if (!serviceById[id]) continue;

        const order = await createOrder({
          layanan_id: Number(id),
          jumlah: quantity,
          nama: address.recipient,
          nomor_telp: normalizePhoneNumber(address.phone),
          metode_pengiriman: method,
          alamat: method === 'delivery' ? address.address : undefined,
          catatan: address.notes,
          metode_pembayaran: paymentMethod,
          kode_grup: groupCode,
        });

        created.push(order);
      }

      const first = created[0];

      if (!first) {
        setBookingMessage('Pesanan tidak dapat dibuat. Silakan coba lagi.');
        return;
      }

      let photoWarning = '';
      if (Object.keys(photos).length > 0) {
        try {
          await uploadOrderPhotos(groupCode, photos);
        } catch (photoError) {
          photoWarning = ` Pesanan tersimpan, tetapi foto gagal diunggah: ${getApiErrorMessage(photoError)}`;
        }
      }

      saveConfirmationOrder({
        orderId: first.kode_pesanan ?? `#${first.id}`,
        createdAt: first.created_at,
        address,
        items,
        paymentMethod: 'QRIS / E-Wallet',
        shippingMethod: method,
        orderIds: created.map((order) => order.id),
        total: created.reduce((sum, order) => sum + order.total_harga, 0),
        status: first.status_label,
        groupCode,
      });

      if (photoWarning) {
        window.sessionStorage.setItem('eatersive-checkout-warning', photoWarning.trim());
      }

      const { data: response } = await apiClient.post<ApiResponse<MidtransCharge>>(
        '/orders/payment/charge',
        { kode_grup: first.kode_grup || groupCode },
      );
      const payment = response.data;

      if (!payment?.token || !payment.client_key || !payment.snap_js_url) {
        throw new Error('Respons pembayaran Midtrans tidak lengkap. Silakan coba lagi.');
      }

      const snap = await loadMidtransSnap(payment.snap_js_url, payment.client_key);
      snap.pay(payment.token, {
        onSuccess: async () => {
          setBookingMessage('Pembayaran berhasil. Sedang memverifikasi transaksi…');
          try {
            const verification = await verifyOrderPayment(first.id);
            if (verification.status_pembayaran === 'paid') {
              navigate(`/konfirmasi-pesanan?order=${first.id}`);
              return;
            }

            setBookingMessage(
              'Pembayaran belum terverifikasi. Halaman konfirmasi hanya tersedia setelah transaksi lunas.',
            );
          } catch (verificationError) {
            console.error('Tidak dapat memverifikasi pembayaran:', verificationError);
            setBookingMessage(getApiErrorMessage(verificationError));
          }
        },
        onPending: () =>
          setBookingMessage('Pembayaran masih menunggu konfirmasi Midtrans.'),
        onError: () => setBookingMessage('Pembayaran gagal. Silakan coba lagi.'),
        onClose: () => setBookingMessage('Jendela pembayaran ditutup. Pesanan belum dikonfirmasi.'),
      });
    } catch (error) {
      console.error('Tidak dapat membuat pesanan:', error);
      setBookingMessage(getApiErrorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <div id="page-pembayaran">
      <UserHeader />

      <main className="page-wrap">
        <div className="breadcrumbs">
          <Link to="/layanan">
            <span aria-hidden="true">←</span> Kembali ke Layanan
          </Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Pembayaran</span>
        </div>
        <h1 className="page-title">Selesaikan Pembayaran Anda</h1>

        <div className="checkout-layout">
          <div className="checkout-column">
            <section
              className="shipping-section"
              id="metode-pengiriman"
              aria-labelledby="shipping-title"
            >
              <div className="card-title">
                <span className="title-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M3 7h10v9H3zM13 10h4l3 3v3h-7z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <circle cx="7" cy="18" r="1.6" stroke="currentColor" strokeWidth="1.6" />
                    <circle cx="17.5" cy="18" r="1.6" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                </span>
                <div>
                  <h2 id="shipping-title">
                    Metode Pengiriman <span className="shipping-required-badge">Wajib dipilih</span>
                  </h2>
                  <p className="card-hint">Pilih salah satu sebelum melanjutkan pembayaran.</p>
                </div>
              </div>
              <div
                className="shipping-options"
                role="radiogroup"
                aria-labelledby="shipping-title"
                aria-required="true"
              >
                <label
                  className={`shipping-option${
                    shippingMethod === 'delivery' ? ' is-selected' : ''
                  }`}
                >
                  <input
                    type="radio"
                    name="shipping-method"
                    value="delivery"
                    checked={shippingMethod === 'delivery'}
                    onChange={() => handleShippingMethodChange('delivery')}
                  />
                  <span className="shipping-option-copy">
                    <strong>Delivery (Antar Jemput)</strong>
                    <small>
                      Kurir menjemput dan mengantar sepatu. Hanya tersedia untuk area Surabaya.
                    </small>
                  </span>
                  <span className="shipping-radio" aria-hidden="true" />
                </label>
                <label
                  className={`shipping-option${
                    shippingMethod === 'pickup' ? ' is-selected' : ''
                  }`}
                >
                  <input
                    type="radio"
                    name="shipping-method"
                    value="pickup"
                    checked={shippingMethod === 'pickup'}
                    onChange={() => handleShippingMethodChange('pickup')}
                  />
                  <span className="shipping-option-copy">
                    <strong>Pick Up Mandiri</strong>
                    <small>
                      Antar dan ambil sendiri sepatu di outlet EaterSive Surabaya.
                    </small>
                  </span>
                  <span className="shipping-radio" aria-hidden="true" />
                </label>
              </div>
              <p
                className={`shipping-message${shippingMessage ? ' is-error' : ''}`}
                role="status"
                aria-live="polite"
              >
                {shippingMessage}
              </p>
            </section>

            {shippingMethod ? (
              <section className="address-card" aria-labelledby="address-title">
                <div className="card-title">
                  <span className="title-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      {shippingMethod === 'delivery' ? (
                        <>
                          <path
                            d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"
                            stroke="currentColor"
                            strokeWidth="1.8"
                          />
                          <circle
                            cx="12"
                            cy="10"
                            r="2.4"
                            stroke="currentColor"
                            strokeWidth="1.8"
                          />
                        </>
                      ) : (
                        <>
                          <path
                            d="M4 9h16l-1.2 10.2a1.5 1.5 0 0 1-1.5 1.3H6.7a1.5 1.5 0 0 1-1.5-1.3L4 9Z"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                        </>
                      )}
                    </svg>
                  </span>
                  <div>
                    <h2 id="address-title">
                      {shippingMethod === 'delivery' ? 'Alamat Penjemputan' : 'Data Pemesan'}
                    </h2>
                    <p className="card-hint">
                      {shippingMethod === 'delivery'
                        ? 'Alamat harus berada di area Surabaya agar dapat dijemput kurir.'
                        : 'Kami hubungi Anda di nomor terdaftar saat sepatu siap diambil.'}
                    </p>
                  </div>
                </div>
                <form id="address-form" ref={formRef} onSubmit={handleSaveAddress}>
                  {shippingMethod === 'pickup' && (
                    <div className="pickup-outlet">
                      <strong>{PICKUP_OUTLET.name}</strong>
                      <span>{PICKUP_OUTLET.address}</span>
                      <small>{PICKUP_OUTLET.hours}</small>
                    </div>
                  )}
                  {shippingMethod === 'delivery' && (
                    <label className="form-field">
                      <span>Alamat Lengkap</span>
                      <input
                        name="address"
                        autoComplete="street-address"
                        placeholder="Contoh: Jl. Gajah Mada Baru No. 135, Wonokromo, Surabaya"
                        value={address.address}
                        onChange={(event) => updateAddress('address', event.target.value)}
                        onBlur={() => {
                          const trimmed = address.address.trim();
                          if (trimmed !== address.address) updateAddress('address', trimmed);
                        }}
                        required
                      />
                      <small className="field-hint">
                        Tulis alamat lengkap di Surabaya: nama jalan, nomor rumah, RT/RW,
                        kelurahan, dan kecamatan.
                      </small>
                    </label>
                  )}
                  <label className="form-field">
                    <span>Nama Penerima</span>
                    <input
                      name="recipient"
                      autoComplete="name"
                      placeholder="Contoh: Jeong Jaehyun"
                      value={address.recipient}
                      onChange={(event) => updateAddress('recipient', event.target.value)}
                      required
                    />
                  </label>
                <label className="form-field">
                  <span>Nomor Telp</span>
                  <input
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="Contoh: +6281234567890"
                    value={address.phone}
                    onChange={(event) => updateAddress('phone', event.target.value)}
                    onBlur={() => {
                      const normalized = normalizePhoneNumber(address.phone);
                      if (normalized !== address.phone) updateAddress('phone', normalized);
                    }}
                    required
                  />
                  <small className="field-hint">
                    Wajib diawali +62. Nomor yang diawali 0 akan otomatis diubah, mis. 0812…
                    menjadi +62812…
                  </small>
                </label>
                <label className="form-field">
                  <span>Catatan</span>
                  <input
                    name="notes"
                    placeholder="Contoh: Rumah warna hitam"
                    value={address.notes}
                    onChange={(event) => updateAddress('notes', event.target.value)}
                  />
                </label>
                <div className="address-actions">
                  <p
                    className={`address-message${addressMessageError ? ' is-error' : ''}`}
                    role="status"
                    aria-live="polite"
                  >
                    {addressMessage}
                  </p>
                  <button className="save-button" type="submit">
                    Simpan {shippingMethod === 'delivery' ? 'Alamat' : 'Data'}
                  </button>
                </div>
                </form>
              </section>
            ) : (
              <section className="address-card address-card--waiting">
                <div className="card-title">
                  <span className="title-icon" aria-hidden="true">
                    ⌖
                  </span>
                  <h2 id="address-title">Data Pemesan</h2>
                </div>
                <p className="address-waiting">
                  Pilih metode pengiriman di atas untuk mengisi data pemesan dan alamat.
                </p>
              </section>
            )}

            <section
              className="item-photo-card"
              id="foto-sepatu"
              aria-labelledby="item-photo-title"
            >
              <div className="card-title">
                <span className="title-icon" aria-hidden="true">
                  ▣
                </span>
                <div>
                  <h2 id="item-photo-title">
                    Foto Sepatu <span className="item-photo-required-badge">Wajib</span>
                  </h2>
                  <p>
                    Unggah 4 sisi sepatu sebelum booking: depan, kanan, kiri, dan atas. Foto ini
                    menjadi bukti kondisi awal sepatu, sehingga petugas dapat menangani sesuai
                    kondisi dan menghindari kesalahpahaman atau klaim yang tidak diinginkan.
                    Format JPG/PNG/WebP, maksimal 4 MB per foto.
                  </p>
                </div>
              </div>
              <div className="item-photo-grid">
                {PHOTO_SIDES.map((side) => (
                  <div className={`item-photo-slot${previews[side] ? ' has-photo' : ''}`} key={side}>
                    {previews[side] ? (
                      <>
                        <img src={previews[side]} alt={`Foto sepatu ${PHOTO_SIDE_LABELS[side]}`} />
                        <button
                          className="item-photo-remove"
                          type="button"
                          aria-label={`Hapus foto ${PHOTO_SIDE_LABELS[side]}`}
                          onClick={() => removePhoto(side)}
                        >
                          ×
                        </button>
                        <span className="item-photo-label">{PHOTO_SIDE_LABELS[side]}</span>
                      </>
                    ) : (
                      <label className="item-photo-picker">
                        <span className="item-photo-icon" aria-hidden="true">
                          +
                        </span>
                        <strong>{PHOTO_SIDE_LABELS[side]}</strong>
                        <small>Pilih foto</small>
                        <span className="item-photo-required-badge">Wajib</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => handlePhotoChange(side, event)}
                        />
                      </label>
                    )}
                  </div>
                ))}
              </div>
              <p
                className={`item-photo-status${
                  uploadedPhotoCount === PHOTO_SIDES.length ? ' is-complete' : ''
                }`}
                role="status"
                aria-live="polite"
              >
                {uploadedPhotoCount === PHOTO_SIDES.length
                  ? '✓ Semua foto wajib sudah lengkap.'
                  : `Wajib: ${uploadedPhotoCount} dari ${PHOTO_SIDES.length} foto terunggah. Lengkapi semua sisi untuk melanjutkan booking.`}
              </p>
            </section>

            <section className="method-section" aria-labelledby="method-title">
              <h2 id="method-title">Metode Pembayaran</h2>
              <label className="payment-method is-selected">
                <input
                  type="radio"
                  name="payment-method"
                  value="qris"
                  checked
                  readOnly
                />
                <span className="qris-icon" aria-hidden="true">
                  <svg viewBox="0 0 32 32" fill="none">
                    <path
                      d="M5 5h8v8H5zM19 5h8v8h-8zM5 19h8v8H5z"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <path
                      d="M8 8h2v2H8zm14 0h2v2h-2zM8 22h2v2H8zm8-7h3v3h-3zm5 0h5m-5 3h2m-7 2h3v5m4-5h5v5h-5z"
                      fill="currentColor"
                    />
                  </svg>
                </span>
                <span className="method-copy">
                  <strong>QRIS (Pembayaran Instan)</strong>
                  <small>Scan QRIS, terverifikasi otomatis</small>
                  <span className="wallet-list">
                    <i>Shopeepay</i>
                    <i>Gopay</i>
                    <i>OVO</i>
                    <i>LinkAja</i>
                    <i>Dana</i>
                  </span>
                </span>
                <span className="radio-indicator" aria-hidden="true" />
              </label>

            </section>
          </div>

          <div className="payment-column">
            <div className="security-label">
              <span aria-hidden="true">♢</span> Terenkripsi Aman
            </div>
            <section className="summary-card" aria-labelledby="summary-title">
              <div className="summary-heading">
                <h2 id="summary-title">Ringkasan Pesanan</h2>
                <p>Detail layanan yang telah Anda pilih</p>
              </div>
              <ul className="summary-items" aria-live="polite">
                {orderItems.map(({ service, quantity }) => (
                  <li className="summary-item" key={service.id}>
                    {service.thumbnail ? (
                      <img src={service.thumbnail} alt="" loading="lazy" />
                    ) : (
                      <span className="summary-item-placeholder" aria-hidden="true">
                        Foto
                      </span>
                    )}
                    <span className="summary-item-info">
                      <strong>
                        {quantity > 1 ? `${service.name} × ${quantity}` : service.name}
                      </strong>
                      <small>{service.description}</small>
                    </span>
                    <span className="summary-item-price">
                      {formatCurrency(service.price * quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              {orderItems.length === 0 && (
                <div className="summary-empty">
                  Pesanan belum tersedia. <Link to="/layanan">Pilih layanan</Link> terlebih
                  dahulu.
                </div>
              )}

              {session?.isMember && (
                <p className="member-notice">
                  <strong>Member {session.membershipPlan ?? 'EaterSive'}</strong> aktif — diskon{' '}
                  {discountPercent}% diterapkan otomatis.
                </p>
              )}

              <div className="summary-breakdown">
                <div>
                  <span>Metode pengiriman</span>
                  <span>
                    {shippingMethod ? SHIPPING_METHOD_LABELS[shippingMethod] : 'Belum dipilih'}
                  </span>
                </div>
                <div>
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="is-discount">
                    <span>Diskon member ({discountPercent}%)</span>
                    <span>−{formatCurrency(discount)}</span>
                  </div>
                )}
              </div>

              <div className="summary-total">
                <strong>Total Bayar</strong>
                <strong>{formatCurrency(total)}</strong>
              </div>
              <button
                className="book-button"
                type="button"
                disabled={orderItems.length === 0 || pending}
                onClick={handleBooking}
              >
                {pending ? 'Memproses Pesanan…' : 'Booking Sekarang'}
              </button>
              <p className="terms-note">
                Dengan mengklik tombol di atas, Anda menyetujui{' '}
                <Link to="/#faq">Syarat &amp; Ketentuan</Link>
                <br className="desktop-break" /> layanan EaterSive.
              </p>
              <p className="booking-message" role="status" aria-live="polite">
                {bookingMessage}
              </p>
            </section>

            <div className="payment-notes">
              <article>
                <span className="note-icon" aria-hidden="true">
                  ↺
                </span>
                <div>
                  <h3>Kebijakan Pembatalan</h3>
                  <p>
                    Pembatalan dapat dilakukan sebelum kurir kami menjemput sepatu Anda. Refund
                    akan diproses maksimal 3 hari kerja.
                  </p>
                </div>
              </article>
              <article>
                <span className="note-icon" aria-hidden="true">
                  ✓
                </span>
                <div>
                  <h3>Konfirmasi Otomatis</h3>
                  <p>
                    Pembayaran QRIS terverifikasi otomatis. Pembayaran cash dicatat manual oleh
                    owner saat pelunasan.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </div>
      </main>

      {confirmOpen && (
        <div
          className="booking-modal-backdrop"
          role="presentation"
          onClick={() => {
            if (!pending) setConfirmOpen(false);
          }}
        >
          <div
            className="booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-confirm-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="booking-confirm-title">Apakah Anda sudah yakin?</h2>
            <div className="booking-modal-summary">
              <div>
                <span>Metode pengiriman</span>
                <strong>
                  {shippingMethod ? SHIPPING_METHOD_LABELS[shippingMethod] : 'Belum dipilih'}
                </strong>
              </div>
              <div>
                <span>Subtotal</span>
                <strong>{formatCurrency(subtotal)}</strong>
              </div>
              {session?.isMember && (
                <div className="booking-modal-discount">
                  <span>
                    <span className="booking-discount-icon" aria-hidden="true">
                      %
                    </span>
                    Diskon member ({discountPercent}%)
                  </span>
                  <strong>−{formatCurrency(discount)}</strong>
                </div>
              )}
              <div className="booking-modal-total">
                <span>Total pembayaran</span>
                <strong>{formatCurrency(total)}</strong>
              </div>
            </div>
            <p>
              Pastikan layanan, {shippingMethod === 'pickup' ? 'data pemesan' : 'alamat'}, dan
              metode pembayaran sudah benar sebelum melanjutkan.
            </p>
            <div className="booking-modal-actions">
              <button
                className="booking-modal-cancel"
                type="button"
                disabled={pending}
                onClick={() => setConfirmOpen(false)}
              >
                Batal
              </button>
              <button
                className="booking-modal-confirm"
                type="button"
                autoFocus
                disabled={pending}
                onClick={confirmBooking}
              >
                {pending ? 'Memproses Pesanan…' : 'Ya, Booking Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
