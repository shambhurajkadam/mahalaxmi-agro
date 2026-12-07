import React, { useState } from 'react';
import { QrCode, RefreshCw, Search, SlidersHorizontal, Wifi, WifiOff } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Category, Product, StockStatus } from '../types';
import { formatINR } from '../utils/api';
import { QrScannerModal } from './QrScannerModal';
import { SafeImage } from './SafeImage';

interface CatalogViewProps {
  categories: Category[];
  products: Product[];
  searchQuery: string;
  selectedCategoryId: number | null;
  stockFilter: StockStatus | 'all';
  liveStockConnected?: boolean;
  lastStockSyncedAt?: string;
  recentStockProductIds?: number[];
  onRefreshLiveStock?: () => Promise<void>;
  onSearchChange: (q: string) => void;
  onCategoryChange: (catId: number | null) => void;
  onStockFilterChange: (status: StockStatus | 'all') => void;
  onSelectProduct: (product: Product) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  categories,
  products,
  searchQuery,
  selectedCategoryId,
  stockFilter,
  liveStockConnected = false,
  lastStockSyncedAt = '',
  recentStockProductIds = [],
  onRefreshLiveStock,
  onSearchChange,
  onCategoryChange,
  onStockFilterChange,
  onSelectProduct,
}) => {
  const { tr, localizeStock, localizeCategoryName } = useLanguage();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const q = searchQuery.trim().toLowerCase();
  const filtered = products.filter((p) => {
    if (selectedCategoryId && p.categoryId !== selectedCategoryId) return false;
    if (stockFilter !== 'all' && p.stockStatus !== stockFilter) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="py-8 space-y-6 pb-24 md:pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
            {tr('Product Catalog', 'उत्पादने व साठा')}
          </h1>
          <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
            {tr(
              'Search agricultural inputs, seeds, crop protection, irrigation hardware, and tools.',
              'खते, बियाणे, कीटकनाशके, ठिबक सिंचन साहित्य आणि शेती अवजारे शोधा.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              liveStockConnected
                ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                : 'text-[#B45309] dark:text-[#FBBF24]'
            }`}
          >
            {liveStockConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{liveStockConnected ? tr('Live Stock', 'थेट साठा') : tr('Syncing', 'सिंक')}</span>
            {lastStockSyncedAt && (
              <span className="font-normal opacity-80">
                ({new Date(lastStockSyncedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })})
              </span>
            )}
          </span>
          {onRefreshLiveStock && (
            <button
              type="button"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefreshLiveStock();
                } finally {
                  setRefreshing(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-2.5 py-1 text-[11px] font-sans font-medium text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{tr('Refresh', 'रिफ्रेश')}</span>
            </button>
          )}
          <span>
            {tr(
              `Showing ${filtered.length} of ${products.length} products`,
              `एकूण ${products.length} पैकी ${filtered.length} उत्पादने`
            )}
          </span>
        </div>
      </div>

      {/* Search & Stock Filters */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex items-center gap-2.5 flex-1 max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={tr(
                'Search by product name, brand, or active ingredient...',
                'उत्पादनाचे नाव, कंपनी किंवा घटकावरून शोधा...'
              )}
              className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] pl-10 pr-4 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A] dark:focus:border-[#4ADE80]"
            />
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-4 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white dark:hover:bg-[#1B5E3A] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={tr('Scan product label QR code', 'उत्पादन लेबलवरील QR कोड स्कॅन करा')}
            aria-label={tr('Scan product label QR code', 'उत्पादन लेबलवरील QR कोड स्कॅन करा')}
          >
            <QrCode className="w-4 h-4" />
            <span>{tr('Scan QR', 'QR स्कॅन')}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          <SlidersHorizontal className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] shrink-0" />
          {(
            [
              { id: 'all', label: tr('All Stock', 'सर्व साठा') },
              { id: 'in_stock', label: tr('In Stock', 'उपलब्ध') },
              { id: 'low_stock', label: tr('Low Stock', 'कमी साठा') },
              { id: 'out_of_stock', label: tr('Out of Stock', 'संपले आहे') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onStockFilterChange(item.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                stockFilter === item.id
                  ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                  : 'bg-white dark:bg-[#131B16] text-[#525E55] dark:text-[#A5B5AA] border-[#E4E6E0] dark:border-[#243329] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 12 Category Interactive Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E4E6E0] dark:border-[#243329]">
        <button
          type="button"
          onClick={() => onCategoryChange(null)}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedCategoryId === null
              ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
              : 'bg-[#EEF2ED] dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8] hover:bg-[#E2E8E0] dark:hover:bg-[#1E2C23]'
          }`}
        >
          {tr('All Categories', 'सर्व श्रेणी')}
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onCategoryChange(cat.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategoryId === cat.id
                ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
                : 'bg-[#EEF2ED] dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8] hover:bg-[#E2E8E0] dark:hover:bg-[#1E2C23]'
            }`}
          >
            {localizeCategoryName(cat.name)}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-12 text-center space-y-3">
          <p className="text-base font-semibold text-[#18201B] dark:text-[#F1F5F2]">
            {tr(
              'No products match your current search or filter',
              'तुमच्या शोधाशी जुळणारे उत्पादन सापडले नाही'
            )}
          </p>
          <p className="text-sm text-[#525E55] dark:text-[#A5B5AA]">
            {tr(
              'Try clearing the category or stock filter, or ask our staff directly in chat.',
              'श्रेणी किंवा साठा फिल्टर बदला, किंवा थेट चॅटमध्ये आमच्या टीमला विचारा.'
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onCategoryChange(null);
              onStockFilterChange('all');
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1B5E3A] text-white text-xs font-medium hover:bg-[#154A2E] cursor-pointer"
          >
            {tr('Reset Filters', 'फिल्टर काढा')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((product) => {
            const rawCatName =
              categories.find((c) => c.id === product.categoryId)?.name || 'Input';
            const catName = localizeCategoryName(rawCatName);
            const stockColor =
              product.stockStatus === 'in_stock'
                ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                : product.stockStatus === 'low_stock'
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : 'text-[#B91C1C] dark:text-[#F87171]';

            return (
              <div
                key={product.id}
                onClick={() => onSelectProduct(product)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectProduct(product);
                  }
                }}
                role="button"
                tabIndex={0}
                className="group rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-[#F3F4F1] dark:bg-[#18221C] overflow-hidden">
                  <SafeImage
                    src={product.imageUrl}
                    alt={product.name}
                    fallbackLabel={product.name}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                      <span className="truncate">{catName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{product.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold shrink-0 font-mono tabular-nums ${stockColor}`}>
                        {localizeStock(product.stockStatus)} ({product.stockQty})
                      </span>
                      {recentStockProductIds.includes(product.id) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1B5E3A] dark:text-[#4ADE80] font-semibold shrink-0">
                            {tr('Updated', 'अपडेट')}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-[#18201B] dark:text-[#F1F5F2] line-clamp-1">
                      {product.name}
                    </h3>
                    <p className="mt-1 text-sm text-[#525E55] dark:text-[#A5B5AA] line-clamp-2">
                      {product.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#E4E6E0] dark:border-[#243329] flex items-center justify-between">
                    <div>
                      <span className="text-base font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                        {formatINR(product.price)}
                      </span>
                      <span className="text-xs text-[#525E55] dark:text-[#A5B5AA] ml-1.5">/ {product.unit}</span>
                    </div>
                    <span className="text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] group-hover:underline">
                      {tr('Details & Safety', 'माहिती व सुरक्षितता')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {scannerOpen && (
        <QrScannerModal
          products={products}
          onClose={() => setScannerOpen(false)}
          onSelectProduct={(product) => {
            setScannerOpen(false);
            onSelectProduct(product);
          }}
          onApplySearch={(query) => {
            onCategoryChange(null);
            onStockFilterChange('all');
            onSearchChange(query);
          }}
        />
      )}
    </div>
  );
};
