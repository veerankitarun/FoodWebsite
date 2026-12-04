export const API_BASE = import.meta.env.VITE_API_BASE || '';

export async function apiRequest(url, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? options.headers || {}
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const target = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const res = await fetch(target, {
    credentials: 'include',
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const FALLBACK_FOOD_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
      <rect width="600" height="450" fill="#F7EDE0"/>
      <circle cx="300" cy="210" r="105" fill="#E8D1B5"/>
      <circle cx="300" cy="210" r="78" fill="#B43B1B" opacity="0.85"/>
      <text x="300" y="365" font-family="Georgia, serif" font-size="24" fill="#5A3D28" text-anchor="middle">Homemade Kitchen Craft</text>
    </svg>`
  );

export function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}
