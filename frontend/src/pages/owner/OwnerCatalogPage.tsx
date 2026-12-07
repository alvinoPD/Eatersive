import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import OwnerShell from '../../components/owner/OwnerShell';
import UndoToast from '../../components/shared/UndoToast';
import { getApiErrorMessage } from '../../api/client';
import {
  createLayanan,
  deleteLayanan,
  fetchLayanan,
  restoreLayanan,
  updateLayanan,
  uploadLayananPhoto,
  type Layanan,
} from '../../api/layanan';
import { formatCurrency } from '../../lib/checkout';
import type { OwnerCatalogService, ServiceCategory } from '../../types/eatersive';
import '../../styles/owner-catalog.css';
import '../../styles/owner-widgets.css';

type CategoryFilter = 'all' | ServiceCategory;
type SortOption = 'newest' | 'oldest' | 'name' | 'price-low' | 'price-high';

const CATEGORIES: ServiceCategory[] = ['Cleaning', 'Unyellowing', 'Repair', 'Treatment'];

/** Mengubah data backend (`nama`, `harga`) menjadi tipe UI owner. */
function toOwnerService(item: Layanan): OwnerCatalogService {
  return {
    id: String(item.id),
    name: item.nama,
    description: item.deskripsi ?? '',
    category: (item.kategori ?? 'Cleaning') as ServiceCategory,
    price: Number(item.harga),
    estimate: item.estimasi ?? '2–3 Hari',
    active: item.aktif === true,
    image: item.foto ?? '',
    sequence: item.id,
  };
}

export default function OwnerCatalogPage() {
  const [services, setServices] = useState<OwnerCatalogService[]>([]);
  const [pageMessage, setPageMessage] = useState('');
  const [deletedService, setDeletedService] = useState<OwnerCatalogService | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dialogMessage, setDialogMessage] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [dragging, setDragging] = useState(false);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<ServiceCategory>('Cleaning');
  const [formPrice, setFormPrice] = useState('');
  const [formEstimate, setFormEstimate] = useState('');
  const [formActive, setFormActive] = useState('true');
  const [formDescription, setFormDescription] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    document.title = 'Kelola Katalog — EaterSive';
  }, []);

  async function reload() {
    try {
      setLoading(true);
      const list = await fetchLayanan(true);
      setServices(list.map(toOwnerService));
      setPageMessage('');
    } catch (error) {
      setPageMessage(getApiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;

    fetchLayanan(true)
      .then((list) => {
        if (!alive) return;
        setServices(list.map(toOwnerService));
        setPageMessage('');
      })
      .catch((error) => {
        if (alive) setPageMessage(getApiErrorMessage(error));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (dialogOpen && !dialog.open) dialog.showModal();
    if (!dialogOpen && dialog.open) dialog.close();
  }, [dialogOpen]);

  const visibleServices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id');
    return services
      .filter((service) => {
        const matchesQuery = `${service.name} ${service.description} ${service.category}`
          .toLocaleLowerCase('id')
          .includes(query);
        return matchesQuery && (category === 'all' || service.category === category);
      })
      .sort((first, second) => {
        switch (sort) {
          case 'oldest':
            return first.sequence - second.sequence;
          case 'name':
            return first.name.localeCompare(second.name, 'id');
          case 'price-low':
            return first.price - second.price;
          case 'price-high':
            return second.price - first.price;
          default:
            return second.sequence - first.sequence;
        }
      });
  }, [category, search, services, sort]);

  const activeCount = services.filter((service) => service.active).length;

  function openServiceDialog(service: OwnerCatalogService | null) {
    setEditingId(service?.id ?? null);
    setFormName(service?.name ?? '');
    setFormCategory(service?.category ?? 'Cleaning');
    setFormPrice(service ? String(service.price) : '');
    setFormEstimate(service?.estimate ?? '');
    setFormActive(String(service?.active ?? true));
    setFormDescription(service?.description ?? '');
    setPhotoFile(null);
    setPhotoPreview(service?.image ?? '');
    setDialogMessage('');
    setDialogOpen(true);
  }

  function closeServiceDialog() {
    setDialogOpen(false);
  }

  function readPhoto(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setDialogMessage('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setDialogMessage('Ukuran foto maksimal 4 MB.');
      return;
    }

    setDialogMessage('');
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    const [file] = Array.from(event.dataTransfer.files);
    if (file) readPhoto(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formRef.current?.reportValidity()) return;

    if (!photoPreview || (!editingId && !photoFile)) {
      setDialogMessage('Unggah foto layanan agar gambar yang tampil sesuai dengan nama layanan.');
      return;
    }

    const payload = {
      nama: formName.trim(),
      deskripsi: formDescription.trim(),
      harga: Number(formPrice),
      kategori: formCategory,
      estimasi: formEstimate.trim(),
      aktif: formActive === 'true',
    };

    try {
      if (editingId) {
        await updateLayanan(editingId, payload);
        if (photoFile) await uploadLayananPhoto(editingId, photoFile);
      } else {
        if (!photoFile) {
          setDialogMessage('Pilih foto layanan sebelum menyimpan layanan baru.');
          return;
        }
        await createLayanan(payload, photoFile);
      }

      closeServiceDialog();
      await reload();
      setPageMessage(
        editingId ? 'Layanan berhasil diperbarui.' : 'Layanan berhasil ditambahkan.',
      );
    } catch (error) {
      setDialogMessage(getApiErrorMessage(error));
    }
  }

  async function toggleActive(service: OwnerCatalogService) {
    try {
      await updateLayanan(service.id, { aktif: !service.active });
      await reload();
      setPageMessage(
        `Layanan ${service.name} berhasil ${
          service.active ? 'dinonaktifkan' : 'diaktifkan'
        }.`,
      );
    } catch (error) {
      setPageMessage(getApiErrorMessage(error));
    }
  }

  async function deleteService(service: OwnerCatalogService) {
    try {
      await deleteLayanan(service.id);
      await reload();
      setPageMessage(`Layanan ${service.name} berhasil dihapus.`);
      setDeletedService(service);
    } catch (error) {
      setPageMessage(getApiErrorMessage(error));
    }
  }

  async function undoDeleteService() {
    if (!deletedService) return;

    const service = deletedService;
    setDeletedService(null);

    try {
      await restoreLayanan(service.id);
      await reload();
      setPageMessage(`Layanan ${service.name} berhasil dipulihkan.`);
    } catch (error) {
      setPageMessage(getApiErrorMessage(error));
    }
  }

  return (
    <div id="page-owner-catalog">
      <OwnerShell
        pageId="page-owner-catalog-shell"
        shellClassName="catalog-shell"
        activeNav="catalog"
      >
        <main className="catalog-content">
          <section className="page-heading" aria-labelledby="page-title">
            <div>
              <h1 id="page-title">Kelola Katalog</h1>
              <p>Atur daftar layanan cuci, perbaikan, dan perawatan sepatu Anda.</p>
            </div>
            <button
              className="add-service-button"
              type="button"
              onClick={() => openServiceDialog(null)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Tambah Layanan
            </button>
          </section>

          <section className="summary-grid" aria-label="Ringkasan katalog">
            <article className="summary-card summary-card--total">
              <span className="summary-icon summary-icon--blue" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
                  <path d="m4.2 7.6 7.8 4.5 7.8-4.5M12 12v9" />
                </svg>
              </span>
              <div>
                <p>Total Layanan</p>
                <strong>{services.length}</strong>
              </div>
              <svg
                className="summary-chart"
                viewBox="0 0 240 60"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="catalog-gradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#2862ed" stopOpacity=".28" />
                    <stop offset="1" stopColor="#2862ed" stopOpacity=".04" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 43 C35 45 45 50 73 39 S117 26 145 18 S193 3 211 9 S231 17 240 14 V60 H0Z"
                  fill="url(#catalog-gradient)"
                />
                <path
                  d="M0 43 C35 45 45 50 73 39 S117 26 145 18 S193 3 211 9 S231 17 240 14"
                  fill="none"
                  stroke="#2862ed"
                  strokeWidth="2"
                />
              </svg>
            </article>
            <article className="summary-card">
              <span className="summary-icon summary-icon--green" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" />
                  <path d="m8.5 12 2.3 2.3 4.8-5" />
                </svg>
              </span>
              <div>
                <p>Layanan Aktif</p>
                <strong>{activeCount}</strong>
              </div>
            </article>
            <article className="summary-card">
              <span className="summary-icon summary-icon--orange" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 8v5m0 3h.01" />
                </svg>
              </span>
              <div>
                <p>Butuh Update</p>
                <strong>{services.length - activeCount}</strong>
              </div>
            </article>
          </section>

          <section className="catalog-panel" aria-label="Daftar layanan">
            <div className="table-toolbar">
              <label className="search-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10.8" cy="10.8" r="6.3" />
                  <path d="m16 16 4 4" />
                </svg>
                <span className="visually-hidden">Cari nama layanan atau kategori</span>
                <input
                  ref={searchRef}
                  type="search"
                  placeholder="Cari nama layanan atau kategori..."
                  autoComplete="off"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label className="select-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 5h16l-6.2 7.2V19l-3.6-1.8v-5L4 5Z" />
                </svg>
                <span className="visually-hidden">Filter kategori</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value as CategoryFilter)}
                >
                  <option value="all">Filter Kategori</option>
                  {CATEGORIES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <span className="select-chevron" aria-hidden="true">
                  ⌄
                </span>
              </label>
              <label className="select-field select-field--sort">
                <span className="visually-hidden">Urutkan katalog</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortOption)}
                >
                  <option value="newest">Urutkan: Terbaru</option>
                  <option value="oldest">Urutkan: Terlama</option>
                  <option value="name">Urutkan: Nama A–Z</option>
                  <option value="price-low">Harga: Terendah</option>
                  <option value="price-high">Harga: Tertinggi</option>
                </select>
                <span className="select-chevron" aria-hidden="true">
                  ⌄
                </span>
              </label>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col" className="number-cell">
                      No
                    </th>
                    <th scope="col">Layanan</th>
                    <th scope="col">Kategori</th>
                    <th scope="col" className="price-cell">
                      Harga
                    </th>
                    <th scope="col">Estimasi</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="actions-heading">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleServices.map((service, index) => (
                    <tr key={service.id}>
                      <td className="number-cell row-number">
                        {String(index + 1).padStart(2, '0')}
                      </td>
                      <td>
                        <div className="service-cell">
                          {service.image && <img src={service.image} alt="" loading="lazy" />}
                          <div className="service-copy">
                            <strong>{service.name}</strong>
                            <span>{service.description}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="category-badge">{service.category}</span>
                      </td>
                      <td className="price-cell">
                        <span className="price-value">{formatCurrency(service.price)}</span>
                      </td>
                      <td>
                        <span className="estimate">
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="12" cy="12" r="8" />
                            <path d="M12 7v5l3 2" />
                          </svg>
                          <span>{service.estimate}</span>
                        </span>
                      </td>
                      <td>
                        <span
                          className={`status ${
                            service.active ? 'status--active' : 'status--inactive'
                          }`}
                        >
                          {service.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="actions-cell">
                        <details
                          className="action-menu"
                          open={openMenuId === service.id}
                          onToggle={(event) => {
                            if (event.currentTarget.open) {
                              /* Tempatkan menu di viewport agar tidak terpotong table-scroll. */
                              const rect = event.currentTarget.getBoundingClientRect();
                              const menuWidth = 150;
                              const menuHeight = 130;
                              const left = Math.min(
                                Math.max(8, rect.right - menuWidth),
                                window.innerWidth - menuWidth - 8,
                              );
                              const top =
                                window.innerHeight - rect.bottom >= menuHeight
                                  ? rect.bottom + 4
                                  : Math.max(8, rect.top - menuHeight - 4);

                              setMenuPosition({ top, left });
                              setOpenMenuId(service.id);
                            } else {
                              setOpenMenuId((current) =>
                                current === service.id ? null : current,
                              );
                            }
                          }}
                        >
                          <summary aria-label={`Aksi untuk ${service.name}`}>⋮</summary>
                          <div
                            className="action-options"
                            style={
                              openMenuId === service.id && menuPosition
                                ? {
                                    position: 'fixed',
                                    top: menuPosition.top,
                                    left: menuPosition.left,
                                    right: 'auto',
                                    zIndex: 80,
                                  }
                                : undefined
                            }
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openServiceDialog(service);
                              }}
                            >
                              Edit layanan
                            </button>
                            <button type="button" onClick={() => toggleActive(service)}>
                              {service.active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button type="button" onClick={() => deleteService(service)}>
                              Hapus layanan
                            </button>
                          </div>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visibleServices.length === 0 && (
                <p className="empty-state">
                  {loading
                    ? 'Memuat katalog…'
                    : services.length === 0
                      ? 'Belum ada layanan pada katalog. Tambahkan layanan pertama Anda dengan tombol “Tambah Layanan”.'
                      : 'Tidak ada layanan yang cocok.'}
                </p>
              )}
            </div>
            <div className="table-footer">
              <p>
                Menampilkan {visibleServices.length} dari {services.length} layanan
              </p>
              <button
                className="reset-button"
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('all');
                  setSort('newest');
                  setPageMessage('');
                  searchRef.current?.focus();
                }}
              >
                Atur Ulang Filter
              </button>
            </div>
          </section>
          <p className="form-message" role="status" aria-live="polite">
            {pageMessage}
          </p>
        </main>
      </OwnerShell>

      <UndoToast
        message={
          deletedService
            ? `Layanan "${deletedService.name}" dihapus.`
            : ''
        }
        onUndo={undoDeleteService}
        onDismiss={() => setDeletedService(null)}
      />

      <dialog
        className="service-dialog"
        ref={dialogRef}
        aria-labelledby="dialog-title"
        onClose={() => setDialogOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeServiceDialog();
        }}
      >
        <form className="service-form" ref={formRef} onSubmit={handleSubmit}>
          <div className="dialog-heading">
            <div>
              <h2 id="dialog-title">
                {editingId ? 'Edit Layanan' : 'Tambah Layanan Baru'}
              </h2>
              <p>Isi detail layanan di bawah ini untuk menambahkannya ke katalog publik.</p>
            </div>
            <button
              className="dialog-close"
              type="button"
              aria-label="Tutup"
              onClick={closeServiceDialog}
            >
              ×
            </button>
          </div>
          <div className="form-field">
            <label htmlFor="service-name">Nama Layanan</label>
            <input
              id="service-name"
              name="name"
              required
              maxLength={60}
              placeholder="Contoh: Deep Cleaning Suede"
              value={formName}
              onChange={(event) => setFormName(event.target.value)}
            />
          </div>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="service-category">Kategori</label>
              <select
                id="service-category"
                name="category"
                required
                value={formCategory}
                onChange={(event) =>
                  setFormCategory(event.target.value as ServiceCategory)
                }
              >
                {CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="service-price">Harga (IDR)</label>
              <input
                id="service-price"
                name="price"
                type="number"
                min="0"
                step="1000"
                required
                placeholder="65000"
                value={formPrice}
                onChange={(event) => setFormPrice(event.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="service-estimate">Estimasi Durasi</label>
              <input
                id="service-estimate"
                name="estimate"
                required
                maxLength={30}
                placeholder="Contoh: 2–3 Hari"
                value={formEstimate}
                onChange={(event) => setFormEstimate(event.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="service-active">Status Awal</label>
              <select
                id="service-active"
                name="active"
                value={formActive}
                onChange={(event) => setFormActive(event.target.value)}
              >
                <option value="true">Aktif</option>
                <option value="false">Nonaktif</option>
              </select>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="service-description">Deskripsi Layanan</label>
            <textarea
              id="service-description"
              name="description"
              rows={3}
              maxLength={180}
              placeholder="Jelaskan apa saja yang didapat pelanggan..."
              value={formDescription}
              onChange={(event) => setFormDescription(event.target.value)}
            />
          </div>
          <div className="form-field">
            <span className="field-label">
              Foto Layanan{formName.trim() ? ` — ${formName.trim()}` : ''} (Wajib)
            </span>
            <input
              className="visually-hidden"
              id="service-photo"
              ref={photoInputRef}
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const [file] = Array.from(event.target.files ?? []);
                if (file) readPhoto(file);
                event.target.value = '';
              }}
            />
            <button
              className={`photo-dropzone${dragging ? ' is-dragging' : ''}`}
              type="button"
              aria-describedby="photo-help"
              onClick={() => photoInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragging(false);
                }
              }}
              onDrop={handleDrop}
            >
              {photoPreview ? (
                <img
                  className="photo-preview"
                  src={photoPreview}
                  alt={`Pratinjau foto layanan ${formName || 'baru'}`}
                />
              ) : (
                <span className="photo-placeholder">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3.5" y="4" width="17" height="16" rx="2" />
                    <circle cx="8.5" cy="9" r="1.5" />
                    <path d="m20.5 15-5-5L5 20" />
                  </svg>
                  <span>Klik atau tarik foto untuk layanan ini</span>
                  <small id="photo-help">Wajib · JPG, PNG, WebP maksimal 4MB</small>
                </span>
              )}
            </button>
            {photoPreview && (
              <button
                className="remove-photo"
                type="button"
                onClick={() => photoInputRef.current?.click()}
              >
                Ganti foto
              </button>
            )}
          </div>
          <p className="dialog-message" role="status" aria-live="polite">
            {dialogMessage}
          </p>
          <div className="dialog-actions">
            <button className="cancel-button" type="button" onClick={closeServiceDialog}>
              Batal
            </button>
            <button className="save-button" type="submit">
              Simpan Layanan
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
