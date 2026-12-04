import React, { useState } from 'react';
import { X, Upload, Plus, Trash2, Loader2, Image as ImageIcon } from 'lucide-react';
import { apiRequest, FALLBACK_FOOD_SVG } from '../../../../packages/shared/api.js';

const CATEGORIES = ['Podis', 'Pachadis', 'Snacks & Sweets'];
const SPICE_LEVELS = ['Mild', 'Medium', 'Spicy', 'None'];

export default function AdminProductModal({ product, onClose, onSaved }) {
  const isEditing = Boolean(product?.id);
  const [form, setForm] = useState({
    name: product?.name || '',
    category: product?.category || 'Podis',
    spice_level: product?.spice_level || 'Medium',
    description: product?.description || '',
    ingredients: product?.ingredients || '',
    image_url: product?.image_url || '',
    is_featured: product?.is_featured ?? false,
    in_stock: product?.in_stock ?? true,
    variants: product?.variants?.length
      ? product.variants
      : [
          { weight: '100g', price: 120 },
          { weight: '250g', price: 270 },
        ],
  });

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('/api/admin/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, image_url: res.imageUrl }));
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const updateVariant = (idx, field, value) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) =>
        i === idx ? { ...v, [field]: value } : v
      ),
    }));
  };

  const addVariant = () => {
    setForm((prev) => ({
      ...prev,
      variants: [...prev.variants, { weight: '500g', price: 450 }],
    }));
  };

  const removeVariant = (idx) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        variants: form.variants.map((v) => ({
          weight: v.weight.trim(),
          price: Number(v.price),
        })),
      };
      const saved = isEditing
        ? await apiRequest(`/api/admin/products/${product.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest('/api/admin/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#EADBC8] bg-[#FFFBF5] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EADBC8] bg-white px-6 py-4">
          <h3 className="font-display text-xl font-bold text-[#2A1C12]">
            {isEditing ? 'Edit Product & Pricing' : 'Add New Food Item'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#5A3D28] hover:bg-[#F7EDE0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 rounded-2xl border border-[#EADBC8] bg-white p-4 sm:grid-cols-3">
            <div className="aspect-[4/3] overflow-hidden rounded-xl bg-[#F7EDE0]">
              <img
                src={form.image_url || FALLBACK_FOOD_SVG}
                alt="Preview"
                onError={(e) => {
                  e.currentTarget.src = FALLBACK_FOOD_SVG;
                }}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between gap-2 sm:col-span-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
                  Product Photo
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#B43B1B] bg-[#FFF2EC] px-4 py-2 text-xs font-bold text-[#B43B1B] hover:bg-[#FFE6DB]">
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {uploading ? 'Uploading...' : 'Upload Image from Device'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#6B4F3A]">
                  <ImageIcon className="h-3.5 w-3.5" /> Or paste Image URL
                </label>
                <input
                  type="text"
                  placeholder="https://... or /uploads/..."
                  value={form.image_url}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, image_url: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#EADBC8] px-3 py-2 text-xs outline-none focus:border-[#B43B1B]"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Product Name *
              </label>
              <input
                required
                type="text"
                placeholder="e.g. Nalla Karam Podi"
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Category *
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((p) => ({ ...p, category: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Spice Level
              </label>
              <select
                value={form.spice_level}
                onChange={(e) =>
                  setForm((p) => ({ ...p, spice_level: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
              >
                {SPICE_LEVELS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Description
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm((p) => ({ ...p, description: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                Ingredients
              </label>
              <input
                type="text"
                placeholder="Urad dal, red chillies, sesame oil..."
                value={form.ingredients}
                onChange={(e) =>
                  setForm((p) => ({ ...p, ingredients: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#EADBC8] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
                Pack Weights & Pricing (₹)
              </span>
              <button
                type="button"
                onClick={addVariant}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F7EDE0] px-2.5 py-1 text-xs font-bold text-[#5A3D28] hover:bg-[#EADBC8]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Pack
              </button>
            </div>

            <div className="space-y-2">
              {form.variants.map((v, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    required
                    type="text"
                    placeholder="Weight (e.g. 250g)"
                    value={v.weight}
                    onChange={(e) => updateVariant(idx, 'weight', e.target.value)}
                    className="w-1/2 rounded-xl border border-[#EADBC8] px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="number"
                    min="1"
                    placeholder="Price ₹"
                    value={v.price}
                    onChange={(e) => updateVariant(idx, 'price', e.target.value)}
                    className="w-1/2 rounded-xl border border-[#EADBC8] px-3 py-2 text-sm"
                  />
                  {form.variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeVariant(idx)}
                      className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-6 px-1 text-sm">
            <label className="flex items-center gap-2 font-medium text-[#2A1C12]">
              <input
                type="checkbox"
                checked={form.in_stock}
                onChange={(e) =>
                  setForm((p) => ({ ...p, in_stock: e.target.checked }))
                }
                className="h-4 w-4 accent-[#B43B1B]"
              />
              In Stock (Visible to Customers)
            </label>
            <label className="flex items-center gap-2 font-medium text-[#2A1C12]">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) =>
                  setForm((p) => ({ ...p, is_featured: e.target.checked }))
                }
                className="h-4 w-4 accent-[#B43B1B]"
              />
              Mark as Bestseller
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#EADBC8] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#EADBC8] bg-white px-5 py-2.5 text-sm font-semibold text-[#5A3D28]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B43B1B] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#932D12] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
