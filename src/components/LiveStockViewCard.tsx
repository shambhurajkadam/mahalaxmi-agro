import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  MessageSquare,
  PackageCheck,
  RefreshCw,
  Search,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Category, Product, StockStatus } from '../types';
import { formatINR } from '../utils/api';
import { SafeImage } from './SafeImage';

interface LiveStockViewCardProps {
  categories: Category[];
  products: Product[];
  liveConnected: boolean;
  lastSyncedAt: string;
  recentProductIds: number[];
  onRefreshStock: () => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onEnquireProduct: (product: Product) => void;
  onOpenCatalogWithStock: (status: StockStatus | 'all') => void;
}

export const LiveStockViewCard: React.FC<LiveStockViewCardProps> = ({
  categories,
  products,
  liveConnected,
  lastSyncedAt,
  recentProductIds,
  onRefreshStock,
  onSelectProduct,
  onEnquireProduct,
  onOpenCatalogWithStock,
}) => {
  const { tr, localizeCategoryName, localizeStock } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StockStatus | 'all'>('all');
  const [categoryId, setCategoryId] = useState<number | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [showAllRows, setShowAllRows] = useState(false);

  const summary = useMemo(() => {
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let totalUnits = 0;
    for (const p of products) {
      if (p.stockStatus === 'in_stock') inStock += 1;
      else if (p.stockStatus === 'low_stock') lowStock += 1;
      else outOfStock += 1;
      totalUnits += Math.max(0, Number(p.stockQty) || 0);
    }
    return { inStock, lowStock, outOfStock, totalUnits };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (statusFilter !== 'all' && p.stockStatus !== statusFilter) return false;
        if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.unit.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aRecent = recentProductIds.includes(a.id) ? 1 : 0;
        const bRecent = recentProductIds.includes(b.id) ? 1 : 0;
        if (aRecent !== bRecent) return bRecent - aRecent;
        const rank = (s: StockStatus) =>
          s === 'in_stock' ? 0 : s === 'low_stock' ? 1 : 2;
        return rank(a.stockStatus) - rank(b.stockStatus);
      });
  }, [products, searchQuery, statusFilter, categoryId, recentProductIds]);

  const displayedProducts = showAllRows
    ? filteredProducts
    : filteredProducts.slice(0, 8);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshStock();
    } finally {
      setRefreshing(false);
    }
  };

  const formattedSyncTime = useMemo(() => {
    if (!lastSyncedAt) return '';
    try {
      return new Date(lastSyncedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  }, [lastSyncedAt]);

  return (
    <section
      id="live-stock-board"
      aria-label={tr('Live Store Stock for Farmers', 'शेतकऱ्यांसाठी थेट दुकान साठा')}
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Header + Real-Time Sync Telemetry */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                <PackageCheck className="w-4 h-4" />
                {tr('Live Store Stock View', 'थेट दुकान साठा स्थिती')}
              </span>
              <span aria-hidden="true" className="text-[#525E55] dark:text-[#A5B5AA]">·</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium ${
                  liveConnected
                    ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                    : 'text-[#B45309] dark:text-[#FBBF24]'
                }`}
              >
                {liveConnected ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#1B5E3A] dark:bg-[#4ADE80]" />
                    <Wifi className="w-3.5 h-3.5" />
                    <span>{tr('Live Connected', 'थेट जोडलेले')}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>{tr('Syncing...', 'सिंक होत आहे...')}</span>
                  </>
                )}
              </span>
              {formattedSyncTime && (
                <>
                  <span aria-hidden="true" className="text-[#525E55] dark:text-[#A5B5AA]">·</span>
                  <span className="font-mono tabular-nums text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                    {tr('Updated', 'अद्ययावत')} {formattedSyncTime}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                'Check Real-Time Counter Stock Before Visiting',
                'दुकानात येण्यापूर्वी सध्याचा थेट साठा पहा'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {tr(
                'Updates automatically as staff update shelf stock at the shop counter.',
                'कर्मचाऱ्यांनी दुकानातील साठा बदलताच येथे तत्काळ थेट संख्या अपडेट होते.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] ${
                  refreshing ? 'animate-spin' : ''
                }`}
              />
              <span>{refreshing ? tr('Refreshing...', 'तपासत आहे...') : tr('Refresh Live Stock', 'थेट साठा तपासा')}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCatalogWithStock(statusFilter)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
            >
              <span>{tr('Full Catalog', 'संपूर्ण यादी')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Interactive Live Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter('in_stock')}
            className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
              statusFilter === 'in_stock'
                ? 'border-[#1B5E3A] bg-[#F4F8F4] dark:bg-[#16271D]'
                : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] hover:border-[#1B5E3A]/40'
            }`}
          >
            <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
              {tr('In Stock Items', 'उपलब्ध उत्पादने')}
            </p>
            <p className="text-xl font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80] mt-0.5">
              {summary.inStock}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('low_stock')}
            className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
              statusFilter === 'low_stock'
                ? 'border-[#B45309] bg-[#FDF8F3] dark:bg-[#231B12]'
                : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] hover:border-[#B45309]/40'
            }`}
          >
            <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
              {tr('Low Stock Alerts', 'कमी साठा')}
            </p>
            <p className="text-xl font-mono tabular-nums font-bold text-[#B45309] dark:text-[#FBBF24] mt-0.5">
              {summary.lowStock}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('out_of_stock')}
            className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
              statusFilter === 'out_of_stock'
                ? 'border-[#B91C1C] bg-[#FEF2F2] dark:bg-[#261414]'
                : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] hover:border-[#B91C1C]/40'
            }`}
          >
            <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
              {tr('Out of Stock', 'संपलेले')}
            </p>
            <p className="text-xl font-mono tabular-nums font-bold text-[#B91C1C] dark:text-[#F87171] mt-0.5">
              {summary.outOfStock}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? 'border-[#18201B] dark:border-[#4ADE80]/50 bg-[#F4F8F4] dark:bg-[#16271D]'
                : 'border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] hover:border-[#18201B]/40'
            }`}
          >
            <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
              {tr('Total Store Units', 'एकूण नग साठा')}
            </p>
            <p className="text-xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2] mt-0.5">
              {summary.totalUnits}
            </p>
          </button>
        </div>
      </div>

      {/* Filter Toolbar + Live Stock List */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex flex-1 flex-col sm:flex-row gap-2.5 max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr(
                  'Filter live stock by product, brand, or pack...',
                  'उत्पादन, कंपनी किंवा पॅकवरून साठा शोधा...'
                )}
                className="w-full min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#0D1310] pl-9 pr-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>

            <select
              value={categoryId === 'all' ? 'all' : String(categoryId)}
              onChange={(e) =>
                setCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label={tr('Filter live stock by category', 'विभागानुसार साठा निवडा')}
              className="min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#0D1310] px-3 text-xs sm:text-sm text-[#18201B] dark:text-[#F1F5F2]"
            >
              <option value="all">{tr('All Categories', 'सर्व विभाग')}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {localizeCategoryName(cat.name)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: tr('All', 'सर्व') },
                { id: 'in_stock', label: tr('In Stock', 'उपलब्ध') },
                { id: 'low_stock', label: tr('Low Stock', 'कमी साठा') },
                { id: 'out_of_stock', label: tr('Out', 'संपले') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === opt.id
                    ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
                    : 'bg-[#EEF2ED] dark:bg-[#18221C] text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {displayedProducts.length === 0 ? (
          <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] p-8 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
            {tr('No products match your live stock filter.', 'या शोधात कोणतेही उत्पादन नाही.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {displayedProducts.map((product) => {
              const rawCat =
                categories.find((c) => c.id === product.categoryId)?.name || 'Input';
              const catLabel = localizeCategoryName(rawCat);
              const isJustUpdated = recentProductIds.includes(product.id);

              const qty = Math.max(0, Number(product.stockQty) || 0);
              const barPct =
                product.stockStatus === 'out_of_stock' || qty === 0
                  ? 0
                  : Math.min(100, Math.max(12, Math.round((qty / 40) * 100)));

              const statusColor =
                product.stockStatus === 'in_stock'
                  ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                  : product.stockStatus === 'low_stock'
                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                  : 'text-[#B91C1C] dark:text-[#F87171]';

              const barColor =
                product.stockStatus === 'in_stock'
                  ? 'bg-[#1B5E3A] dark:bg-[#4ADE80]'
                  : product.stockStatus === 'low_stock'
                  ? 'bg-[#D97706] dark:bg-[#FBBF24]'
                  : 'bg-[#DC2626] dark:bg-[#F87171]';

              return (
                <div
                  key={product.id}
                  className={`rounded-xl border p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isJustUpdated
                      ? 'border-[#1B5E3A] dark:border-[#4ADE80] bg-[#F3F9F5] dark:bg-[#16271D]'
                      : 'border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="w-14 h-14 rounded-lg overflow-hidden bg-[#EEF2ED] dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329] shrink-0 cursor-pointer"
                    >
                      <SafeImage
                        src={product.imageUrl}
                        alt={product.name}
                        fallbackLabel={product.name}
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#525E55] dark:text-[#A5B5AA] truncate">
                          {catLabel} · {product.brand}
                        </span>
                        {isJustUpdated && (
                          <span className="text-[11px] font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                            {tr('Live Updated', 'आत्ताच अपडेट')}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] hover:text-[#1B5E3A] dark:hover:text-[#4ADE80] line-clamp-1 cursor-pointer mt-0.5"
                      >
                        {product.name}
                      </button>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                          {formatINR(product.price)}{' '}
                          <span className="font-sans font-normal text-[#525E55] dark:text-[#A5B5AA]">
                            / {product.unit}
                          </span>
                        </span>
                        <span className={`font-mono tabular-nums font-semibold ${statusColor}`}>
                          {localizeStock(product.stockStatus)} · {qty}{' '}
                          {tr('units', 'नग')}
                        </span>
                      </div>

                      <div className="mt-2 h-1.5 w-full rounded-sm bg-[#E4E6E0] dark:bg-[#243329] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${barColor}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="text-xs font-medium text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
                    >
                      {tr('View Dosage & Safety', 'माहिती व सुरक्षितता पहा')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEnquireProduct(product)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80]/60 bg-white dark:bg-[#131B16] px-3 py-1 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white dark:hover:bg-[#1B5E3A] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>
                        {product.stockStatus === 'out_of_stock'
                          ? tr('Request Restock', 'मागणी नोंदवा')
                          : tr('Book / Enquire', 'राखून ठेवा / विचारा')}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {filteredProducts.length > 8 && (
          <div className="flex items-center justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllRows((prev) => !prev)}
              className="min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-4 py-1.5 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] cursor-pointer"
            >
              {showAllRows
                ? tr('Show Fewer Items', 'कमी उत्पादने पहा')
                : tr(
                    `Show All ${filteredProducts.length} Live Stock Items`,
                    `सर्व ${filteredProducts.length} उत्पादने पहा`
                  )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
