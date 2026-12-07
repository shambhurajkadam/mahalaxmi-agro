import React from 'react';
import { MessageSquare, ShieldAlert, X } from 'lucide-react';
import type { Category, Product } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { formatINR, formatStockLabel } from '../utils/api';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: Product;
  categories: Category[];
  relatedProducts: Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onEnquireChat: (product: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  categories,
  relatedProducts,
  onClose,
  onSelectProduct,
  onEnquireChat,
}) => {
  const { tr, localizeCategoryName, localizeStock } = useLanguage();
  const rawCategoryName =
    categories.find((c) => c.id === product.categoryId)?.name || 'Agriculture Input';
  const categoryName = localizeCategoryName(rawCategoryName);

  const stockTextColor =
    product.stockStatus === 'in_stock'
      ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
      : product.stockStatus === 'low_stock'
      ? 'text-[#B45309] dark:text-[#FBBF24]'
      : 'text-[#B91C1C] dark:text-[#F87171]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="relative w-full max-w-4xl rounded-xl bg-white dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 sm:px-7 py-4 border-b border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C]">
          <div className="flex items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
            <span>{categoryName}</span>
            <span aria-hidden="true">·</span>
            <span>{product.brand}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525E55] dark:text-[#A5B5AA] hover:bg-[#EEF2ED] dark:hover:bg-[#1E2C23] hover:text-[#18201B] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            aria-label="Close product details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-7 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-start">
            <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#F3F4F1] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329]">
              <SafeImage
                src={product.imageUrl}
                alt={product.name}
                fallbackLabel={product.name}
              />
            </div>

            <div className="space-y-4">
              <div>
                <h2
                  id="product-modal-title"
                  className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2] leading-tight"
                >
                  {product.name}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  <span>{product.brand}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {tr('Pack', 'पॅक')}: {product.unit}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${stockTextColor}`}>
                    {localizeStock(product.stockStatus) || formatStockLabel(product.stockStatus)} (
                    {product.stockQty} {tr('available', 'उपलब्ध')})
                  </span>
                </div>
              </div>

              <div className="pt-2 pb-3 border-y border-[#E4E6E0] dark:border-[#243329] flex items-baseline justify-between">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18201B] dark:text-[#F1F5F2]">
                  {formatINR(product.price)}
                </span>
                <span className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Inclusive of Kendra guidance', 'कृषी केंद्र मार्गदर्शनासह')}
                </span>
              </div>

              <p className="text-sm text-[#354039] dark:text-[#D5DFD8] leading-relaxed">{product.description}</p>

              {product.details && (
                <div className="pt-2">
                  <h3 className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                    {tr('Dosage & Technical Details', 'वापराचे प्रमाण व तांत्रिक माहिती')}
                  </h3>
                  <p className="mt-1 text-sm text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                    {product.details}
                  </p>
                </div>
              )}

              {product.safetyInfo && (
                <div className="rounded-lg bg-[#FDF8F3] dark:bg-[#231B12] border border-[#EADBC8] dark:border-[#5C3D1E] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{tr('Safety & Handling Information', 'सुरक्षितता व हाताळणी सूचना')}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#78350F] dark:text-[#E5D3BD] leading-relaxed">
                    {product.safetyInfo}
                  </p>
                </div>
              )}

              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onEnquireChat(product)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{tr('Enquire With Our Team', 'आमच्या तज्ज्ञांना विचारा')}</span>
                </button>
              </div>
            </div>
          </div>

          {relatedProducts.length > 0 && (
            <div className="pt-6 border-t border-[#E4E6E0] dark:border-[#243329]">
              <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2] mb-4">
                {tr('Related in', 'संबंधित उत्पादने:')} {categoryName}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {relatedProducts.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectProduct(rel)}
                    className="text-left rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-3 hover:border-[#1B5E3A]/40 dark:hover:border-[#4ADE80]/40 transition-colors cursor-pointer"
                  >
                    <div className="aspect-[4/3] rounded overflow-hidden bg-[#F3F4F1] dark:bg-[#131B16] mb-2.5">
                      <SafeImage src={rel.imageUrl} alt={rel.name} fallbackLabel={rel.name} />
                    </div>
                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] truncate">{rel.brand}</p>
                    <p className="text-sm font-semibold text-[#18201B] dark:text-[#F1F5F2] line-clamp-1 mt-0.5">
                      {rel.name}
                    </p>
                    <p className="text-sm font-mono tabular-nums font-medium text-[#1B5E3A] dark:text-[#4ADE80] mt-1">
                      {formatINR(rel.price)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
