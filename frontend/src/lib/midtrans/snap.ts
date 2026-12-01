export interface MidtransSnap {
  pay: (
    token: string,
    callbacks: {
      onSuccess: () => void;
      onPending: () => void;
      onError: () => void;
      onClose: () => void;
    },
  ) => void;
}

declare global {
  interface Window {
    snap?: MidtransSnap;
  }
}

export async function loadMidtransSnap(
  snapJsUrl: string,
  clientKey: string,
): Promise<MidtransSnap> {
  if (!window.snap) {
    const script = document.createElement('script');
    script.src = snapJsUrl;
    script.async = true;
    script.dataset.clientKey = clientKey;

    await new Promise<void>((resolve, reject) => {
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener(
        'error',
        () =>
          reject(
            new Error('Snap Midtrans gagal dimuat. Periksa koneksi internet lalu coba lagi.'),
          ),
        { once: true },
      );
      document.head.appendChild(script);
    });
  }

  if (!window.snap) {
    throw new Error('Snap Midtrans tidak tersedia setelah skrip dimuat.');
  }

  return window.snap;
}
