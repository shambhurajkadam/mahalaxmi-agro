export async function apiRequest<T>(
  url: string,
  options: RequestInit & {
    idToken?: string | null;
    guestToken?: string | null;
    farmerToken?: string | null;
  } = {}
): Promise<T> {
  const { idToken, guestToken, farmerToken, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers || {});
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (idToken) {
    mergedHeaders.set('Authorization', `Bearer ${idToken}`);
  }
  if (guestToken) {
    mergedHeaders.set('x-guest-token', guestToken);
  }
  if (farmerToken) {
    mergedHeaders.set('x-farmer-token', farmerToken);
  }

  const res = await fetch(url, {
    ...rest,
    headers: mergedHeaders,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data && data.error) || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fileToCompressedDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file format.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImageFile(
  file: File,
  purpose: 'product' | 'alert' | 'farmer' | 'staff' | 'gallery' | 'chat',
  auth: { idToken?: string | null; guestToken?: string | null; farmerToken?: string | null }
): Promise<{ url: string; fileName: string; mimeType: string }> {
  const dataUrl = await fileToCompressedDataUrl(file);
  return apiRequest('/api/uploads', {
    method: 'POST',
    idToken: auth.idToken,
    guestToken: auth.guestToken,
    farmerToken: auth.farmerToken,
    body: JSON.stringify({
      dataUrl,
      fileName: file.name,
      purpose,
    }),
  });
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function formatAlertTypeLabel(type: string): string {
  switch (type) {
    case 'pest_outbreak':
      return 'Pest Outbreak';
    case 'crop_disease':
      return 'Crop Disease';
    case 'pesticide_safety':
      return 'Pesticide Safety';
    case 'weather_warning':
      return 'Weather Spray Warning';
    case 'seasonal_advisory':
      return 'Seasonal Crop Advisory';
    case 'fertilizer_advisory':
      return 'Fertilizer Advisory';
    default:
      return 'Crop Advisory';
  }
}

export function formatStockLabel(status: string): string {
  switch (status) {
    case 'in_stock':
      return 'In Stock';
    case 'low_stock':
      return 'Low Stock';
    case 'out_of_stock':
      return 'Out of Stock';
    default:
      return 'In Stock';
  }
}
