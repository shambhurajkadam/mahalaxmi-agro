import React, { useEffect, useState } from 'react';
import { Crosshair, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import type {
  Category,
  Farmer,
  FarmerCrop,
  Product,
  StaffPermissions,
  StockStatus,
} from '../types';
import {
  apiRequest,
  formatINR,
  formatStockLabel,
  uploadImageFile,
} from '../utils/api';
import { SafeImage } from './SafeImage';

interface InventoryPanelProps {
  idToken: string;
  categories: Category[];
  products: Product[];
  permissions: StaffPermissions;
  onRefreshStorefront: () => Promise<void>;
}

export const PortalInventoryPanel: React.FC<InventoryPanelProps> = ({
  idToken,
  categories,
  products,
  permissions,
  onRefreshStorefront,
}) => {
  const [searchQ, setSearchQ] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [form, setForm] = useState({
    categoryId: categories[0]?.id || 1,
    name: '',
    brand: '',
    description: '',
    price: 0,
    unit: '1 Unit',
    stockStatus: 'in_stock' as StockStatus,
    stockQty: 10,
    details: '',
    safetyInfo: '',
    isFeatured: false,
    isNew: true,
    imageUrl: '',
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      categoryId: categories[0]?.id || 1,
      name: '',
      brand: '',
      description: '',
      price: 0,
      unit: '1 Unit',
      stockStatus: 'in_stock',
      stockQty: 10,
      details: '',
      safetyInfo: '',
      isFeatured: false,
      isNew: true,
      imageUrl: '',
    });
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      categoryId: p.categoryId,
      name: p.name,
      brand: p.brand,
      description: p.description,
      price: p.price,
      unit: p.unit,
      stockStatus: p.stockStatus,
      stockQty: p.stockQty,
      details: p.details,
      safetyInfo: p.safetyInfo,
      isFeatured: p.isFeatured,
      isNew: p.isNew,
      imageUrl: p.imageUrl,
    });
    setShowForm(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageFile(file, 'product', { idToken });
      setForm((prev) => ({ ...prev, imageUrl: res.url }));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      if (editingId) {
        await apiRequest(`/api/portal/products/${editingId}`, {
          method: 'PATCH',
          idToken,
          body: JSON.stringify(form),
        });
        setFeedback('Product updated.');
      } else {
        await apiRequest('/api/portal/products', {
          method: 'POST',
          idToken,
          body: JSON.stringify(form),
        });
        setFeedback('New product added to catalog.');
      }
      setShowForm(false);
      await onRefreshStorefront();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStock = async (p: Product, nextStatus: StockStatus, nextQty: number) => {
    try {
      await apiRequest(`/api/portal/products/${p.id}/stock`, {
        method: 'PATCH',
        idToken,
        body: JSON.stringify({ stockStatus: nextStatus, stockQty: nextQty }),
      });
      await onRefreshStorefront();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  const handleDelete = async (p: Product) => {
    try {
      await apiRequest(`/api/portal/products/${p.id}`, {
        method: 'DELETE',
        idToken,
      });
      setFeedback(`Removed "${p.name}".`);
      await onRefreshStorefront();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const filtered = products.filter((p) => {
    if (!searchQ.trim()) return true;
    const q = searchQ.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">Product &amp; Stock Management</h2>
          <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
            Update catalog entries, dosage safety notes, and live inventory quantities.
          </p>
        </div>
        {permissions.canAddProducts && (
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-[#D4DCD5] dark:border-[#2C543B] bg-[#F4F8F4] dark:bg-[#16271D] px-4 py-2.5 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80]">
          {feedback}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
            <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {editingId ? 'Edit Product' : 'New Product'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Product Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Brand *
              </label>
              <input
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Category *
              </label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Price (₹) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Pack Unit
              </label>
              <input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="e.g. 500 ml / 25 kg"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Stock Status
              </label>
              <select
                value={form.stockStatus}
                onChange={(e) =>
                  setForm({ ...form, stockStatus: e.target.value as StockStatus })
                }
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              >
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Stock Qty
              </label>
              <input
                type="number"
                min={0}
                value={form.stockQty}
                onChange={(e) => setForm({ ...form, stockQty: Number(e.target.value) })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
              Description *
            </label>
            <textarea
              required
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Dosage &amp; Technical Details
              </label>
              <textarea
                rows={2}
                value={form.details}
                onChange={(e) => setForm({ ...form, details: e.target.value })}
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">
                Safety Information
              </label>
              <textarea
                rows={2}
                value={form.safetyInfo}
                onChange={(e) => setForm({ ...form, safetyInfo: e.target.value })}
                className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] p-3 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-[#18201B] dark:text-[#F1F5F2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                />
                <span>Featured on Home</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-[#18201B] dark:text-[#F1F5F2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isNew}
                  onChange={(e) => setForm({ ...form, isNew: e.target.checked })}
                />
                <span>New Arrival</span>
              </label>
              {permissions.canUploadPhotos && (
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || uploading}
              className="min-h-[42px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer"
            >
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
          placeholder="Filter inventory by name or brand..."
          className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] pl-9 pr-3 text-sm"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16]">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] text-xs font-semibold text-[#525E55] dark:text-[#A5B5AA]">
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4 text-right">Price</th>
              <th className="py-3 px-4">Stock Status</th>
              <th className="py-3 px-4 text-right">Qty</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E6E0] dark:divide-[#243329]">
            {filtered.map((p) => {
              const cat = categories.find((c) => c.id === p.categoryId)?.name || '—';
              return (
                <tr key={p.id} className="hover:bg-[#FBFBF9] dark:hover:bg-[#18221C]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded overflow-hidden bg-[#F3F4F1] dark:bg-[#18221C] shrink-0">
                        <SafeImage src={p.imageUrl} alt={p.name} />
                      </div>
                      <div>
                        <p className="font-semibold text-[#18201B] dark:text-[#F1F5F2]">{p.name}</p>
                        <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                          {p.brand} · {p.unit}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#525E55] dark:text-[#A5B5AA]">{cat}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#18201B] dark:text-[#F1F5F2]">
                    {formatINR(p.price)}
                  </td>
                  <td className="py-3 px-4">
                    {permissions.canChangeStock ? (
                      <select
                        value={p.stockStatus}
                        onChange={(e) =>
                          handleQuickStock(p, e.target.value as StockStatus, p.stockQty)
                        }
                        className="rounded border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-2 py-1 text-xs"
                      >
                        <option value="in_stock">In Stock</option>
                        <option value="low_stock">Low Stock</option>
                        <option value="out_of_stock">Out of Stock</option>
                      </select>
                    ) : (
                      <span className="text-xs text-[#18201B] dark:text-[#F1F5F2]">{formatStockLabel(p.stockStatus)}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {permissions.canChangeStock ? (
                      <input
                        type="number"
                        min={0}
                        defaultValue={p.stockQty}
                        onBlur={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          if (val !== p.stockQty) {
                            handleQuickStock(
                              p,
                              val === 0 ? 'out_of_stock' : val <= 8 ? 'low_stock' : 'in_stock',
                              val
                            );
                          }
                        }}
                        className="w-16 rounded border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-2 py-1 text-right text-xs font-mono tabular-nums"
                      />
                    ) : (
                      <span className="font-mono tabular-nums text-xs text-[#18201B] dark:text-[#F1F5F2]">{p.stockQty}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {permissions.canEditProducts && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                      {permissions.canDeleteProducts && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="text-[#B91C1C] dark:text-[#F87171] hover:opacity-75 p-1 cursor-pointer"
                          title="Delete product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface FarmersPanelProps {
  idToken: string;
  permissions: StaffPermissions;
  gps?: GpsLocationState;
  onRefreshOverview: () => void;
}

export const PortalFarmersPanel: React.FC<FarmersPanelProps> = ({
  idToken,
  permissions,
  gps,
  onRefreshOverview,
}) => {
  const [farmersList, setFarmersList] = useState<Farmer[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showRegister, setShowRegister] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    mobile: '',
    village: '',
    taluka: '',
    district: '',
    landArea: '',
    photoUrl: '',
    notes: '',
    registrationDate: new Date().toISOString().slice(0, 10),
    crops: [{ cropName: '', season: 'Kharif', acreage: '' }] as FarmerCrop[],
  });

  const loadFarmers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (dateFilter) params.set('date', dateFilter);
      const list = await apiRequest<Farmer[]>(`/api/portal/farmers?${params.toString()}`, {
        idToken,
      });
      setFarmersList(list);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load farmers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFarmers();
  }, [searchQ, dateFilter]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageFile(file, 'farmer', { idToken });
      setForm((prev) => ({ ...prev, photoUrl: res.url }));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/api/portal/farmers', {
        method: 'POST',
        idToken,
        body: JSON.stringify(form),
      });
      setFeedback(`Registered farmer ${form.fullName}.`);
      setShowRegister(false);
      setForm({
        fullName: '',
        mobile: '',
        village: '',
        taluka: '',
        district: '',
        landArea: '',
        photoUrl: '',
        notes: '',
        registrationDate: new Date().toISOString().slice(0, 10),
        crops: [{ cropName: '', season: 'Kharif', acreage: '' }],
      });
      await loadFarmers();
      onRefreshOverview();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Farmer registration failed.');
    }
  };

  const handleDelete = async (f: Farmer) => {
    try {
      await apiRequest(`/api/portal/farmers/${f.id}`, {
        method: 'DELETE',
        idToken,
      });
      await loadFarmers();
      onRefreshOverview();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not delete farmer.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            Farmer Registration &amp; Database
          </h2>
          <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
            Private portal registry searchable by farmer name, mobile, village, crop, or date.
          </p>
        </div>

        {permissions.canRegisterFarmers && (
          <button
            type="button"
            onClick={() => setShowRegister((prev) => !prev)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            <span>Register Farmer</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-[#D4DCD5] dark:border-[#2C543B] bg-[#F4F8F4] dark:bg-[#16271D] px-4 py-2.5 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80]">
          {feedback}
        </div>
      )}

      {showRegister && (
        <form
          onSubmit={handleRegister}
          className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243329] pb-3">
            <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">Register New Farmer</h3>
            <button
              type="button"
              onClick={() => setShowRegister(false)}
              className="text-xs text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Full Name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Mobile Number *</label>
              <input
                required
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Registration Date</label>
              <input
                type="date"
                value={form.registrationDate}
                onChange={(e) => setForm({ ...form, registrationDate: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
              Village &amp; Farm Location
            </span>
            {gps && (
              <button
                type="button"
                disabled={gps.status === 'locating'}
                onClick={async () => {
                  const resolved = gps.place || (await gps.enableGps());
                  if (resolved) {
                    setForm((prev) => ({
                      ...prev,
                      village: resolved.village || resolved.shortName || prev.village,
                      taluka: resolved.taluka || prev.taluka,
                      district: resolved.district || prev.district,
                    }));
                  } else if (gps.error) {
                    setFeedback(gps.error);
                  }
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-3 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#EEF2ED] dark:hover:bg-[#1E2C23] disabled:opacity-50 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>
                  {gps.status === 'locating' ? 'Locating...' : 'Fill from GPS'}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Village *</label>
              <input
                required
                value={form.village}
                onChange={(e) => setForm({ ...form, village: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Taluka</label>
              <input
                value={form.taluka}
                onChange={(e) => setForm({ ...form, taluka: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">District</label>
              <input
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Total Land Area</label>
              <input
                value={form.landArea}
                onChange={(e) => setForm({ ...form, landArea: e.target.value })}
                placeholder="e.g. 5.5 Acres"
                className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
              />
            </div>
          </div>

          {/* Farmer Crops */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">Crops Grown</label>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    crops: [...prev.crops, { cropName: '', season: 'Rabi', acreage: '' }],
                  }))
                }
                className="text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
              >
                + Add Another Crop
              </button>
            </div>
            {form.crops.map((c, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  placeholder="Crop name (e.g. Soybean, Wheat)"
                  value={c.cropName}
                  onChange={(e) => {
                    const next = [...form.crops];
                    next[idx].cropName = e.target.value;
                    setForm({ ...form, crops: next });
                  }}
                  className="min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
                />
                <select
                  value={c.season}
                  onChange={(e) => {
                    const next = [...form.crops];
                    next[idx].season = e.target.value;
                    setForm({ ...form, crops: next });
                  }}
                  className="min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
                >
                  <option value="Kharif">Kharif</option>
                  <option value="Rabi">Rabi</option>
                  <option value="Summer">Summer</option>
                  <option value="Annual">Annual / Perennial</option>
                </select>
                <input
                  placeholder="Acreage (e.g. 2.5 Acres)"
                  value={c.acreage}
                  onChange={(e) => {
                    const next = [...form.crops];
                    next[idx].acreage = e.target.value;
                    setForm({ ...form, crops: next });
                  }}
                  className="min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] px-3 text-sm"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1">Agronomy Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Soil type, irrigation source, previous recommendations..."
              className="w-full rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] text-[#18201B] dark:text-[#F1F5F2] p-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            {permissions.canUploadPhotos ? (
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3 py-1.5 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? 'Uploading Photo...'
                    : form.photoUrl
                    ? 'Photo Attached (Change)'
                    : 'Upload Farmer Photo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={uploading}
              className="min-h-[42px] rounded-lg bg-[#1B5E3A] px-5 py-2 text-xs font-medium text-white hover:bg-[#154A2E] cursor-pointer"
            >
              Save Farmer Record
            </button>
          </div>
        </form>
      )}

      {/* Search by Name, Mobile, Village, Crop, or Date */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-lg">
          <Search className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search by farmer name, mobile, village, or crop..."
            className="w-full min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] pl-9 pr-3 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-[#18201B] dark:text-[#F1F5F2] px-3 text-xs font-mono"
            aria-label="Filter by registration date"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            >
              Clear Date
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-8 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
          Loading farmer database...
        </div>
      ) : farmersList.length === 0 ? (
        <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-8 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
          No farmers match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {farmersList.map((f) => (
            <div
              key={f.id}
              className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-[#EEF2ED] dark:bg-[#18221C] shrink-0">
                    <SafeImage
                      src={f.photoUrl}
                      alt={f.fullName}
                      fallbackLabel={f.fullName}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">{f.fullName}</h3>
                      {f.loginId && (
                        <span className="rounded-md border border-[#B7D6C2] dark:border-[#2C543B] bg-[#F3F8F4] dark:bg-[#16271D] px-1.5 py-0.5 text-[11px] font-mono font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                          ID: {f.loginId}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] font-mono tabular-nums">
                      {f.mobile} · Registered {f.registrationDate}
                    </p>
                  </div>
                </div>
                {permissions.canManageFarmers && (
                  <button
                    type="button"
                    onClick={() => handleDelete(f)}
                    className="text-[#B91C1C] dark:text-[#F87171] hover:opacity-75 p-1 cursor-pointer shrink-0"
                    title="Delete farmer record"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="text-xs text-[#354039] dark:text-[#D5DFD8] space-y-1">
                <p>
                  Location: <strong>{f.village}</strong>
                  {f.taluka ? `, Tal. ${f.taluka}` : ''}
                  {f.district ? `, Dist. ${f.district}` : ''}
                  {f.landArea ? ` · Land: ${f.landArea}` : ''}
                </p>
                {f.crops.length > 0 && (
                  <p>
                    Crops:{' '}
                    {f.crops
                      .map(
                        (c) =>
                          `${c.cropName} (${c.season}${c.acreage ? `, ${c.acreage}` : ''})`
                      )
                      .join(' · ')}
                  </p>
                )}
                {f.notes && <p className="text-[#525E55] dark:text-[#A5B5AA] pt-1">{f.notes}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
