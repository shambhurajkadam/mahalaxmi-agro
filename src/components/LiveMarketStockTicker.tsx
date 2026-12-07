import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Pause,
  Play,
  Radio,
  WifiOff,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { MarketStockTickerEvent, Product } from '../types';
import { formatINR } from '../utils/api';

interface LiveMarketStockTickerProps {
  products: Product[];
  tickerEvents: MarketStockTickerEvent[];
  liveConnected: boolean;
  lastSyncedAt: string;
  onSelectProduct: (product: Product) => void;
  onJumpToLiveStock?: () => void;
}

interface TickerEntry {
  key: string;
  product: Product | null;
  productName: string;
  brand: string;
  unit: string;
  price: number;
  priceDelta: number | null;
  stockStatus: Product['stockStatus'];
  stockQty: number;
  stockChanged: boolean;
  isLiveEvent: boolean;
  isDeleted?: boolean;
  timestamp?: string;
}

export const LiveMarketStockTicker: React.FC<LiveMarketStockTickerProps> = ({
  products,
  tickerEvents,
  liveConnected,
  lastSyncedAt,
  onSelectProduct,
  onJumpToLiveStock,
}) => {
  const { tr, localizeStock } = useLanguage();
  const [paused, setPaused] = useState(false);

  const tickerItems: TickerEntry[] = useMemo(() => {
    const seenProductIds = new Set<number>();
    const entries: TickerEntry[] = [];

    // 1. Prioritize live WebSocket updates captured during the session
    for (const ev of tickerEvents.slice(0, 8)) {
      if (ev.eventType === 'deleted') {
        entries.push({
          key: ev.id,
          product: null,
          productName: ev.productName,
          brand: ev.brand,
          unit: ev.unit,
          price: ev.price,
          priceDelta: null,
          stockStatus: 'out_of_stock',
          stockQty: 0,
          stockChanged: true,
          isLiveEvent: true,
          isDeleted: true,
          timestamp: ev.timestamp,
        });
        continue;
      }

      const matched = products.find((p) => p.id === ev.productId) || null;
      seenProductIds.add(ev.productId);
      const priceDelta =
        typeof ev.prevPrice === 'number' && ev.prevPrice !== ev.price
          ? ev.price - ev.prevPrice
          : null;
      const stockChanged =
        (typeof ev.prevStockQty === 'number' && ev.prevStockQty !== ev.stockQty) ||
        (Boolean(ev.prevStockStatus) && ev.prevStockStatus !== ev.stockStatus);

      entries.push({
        key: ev.id,
        product: matched,
        productName: matched?.name || ev.productName,
        brand: matched?.brand || ev.brand,
        unit: matched?.unit || ev.unit,
        price: matched?.price ?? ev.price,
        priceDelta,
        stockStatus: matched?.stockStatus ?? ev.stockStatus,
        stockQty: matched?.stockQty ?? ev.stockQty,
        stockChanged,
        isLiveEvent: true,
        timestamp: ev.timestamp,
      });
    }

    // 2. Fill with key agricultural inputs from the live catalog (featured & core inputs first)
    const prioritizedProducts = [...products].sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;
      return a.id - b.id;
    });

    for (const p of prioritizedProducts) {
      if (seenProductIds.has(p.id)) continue;
      if (entries.length >= 14) break;
      seenProductIds.add(p.id);
      entries.push({
        key: `catalog-${p.id}`,
        product: p,
        productName: p.name,
        brand: p.brand,
        unit: p.unit,
        price: p.price,
        priceDelta: null,
        stockStatus: p.stockStatus,
        stockQty: p.stockQty,
        stockChanged: false,
        isLiveEvent: false,
      });
    }

    return entries;
  }, [products, tickerEvents]);

  const latestEvent = tickerEvents[0] || null;

  const formatClock = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  if (tickerItems.length === 0) return null;

  const renderTrackItems = (copySuffix: string) =>
    tickerItems.map((item) => {
      const stockColor =
        item.stockStatus === 'in_stock'
          ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
          : item.stockStatus === 'low_stock'
          ? 'text-[#B45309] dark:text-[#FBBF24]'
          : 'text-[#B91C1C] dark:text-[#F87171]';

      const content = (
        <div className="inline-flex items-center gap-2.5 px-4 py-1.5 border-r border-[#E4E6E0] dark:border-[#243329] whitespace-nowrap">
          <span className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
            {item.productName}
          </span>
          <span className="text-[11px] text-[#707D73] dark:text-[#8E9F94]">
            {item.unit}
          </span>
          <span className="text-xs font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
            {formatINR(item.price)}
          </span>
          {item.priceDelta !== null && item.priceDelta !== 0 && (
            <span
              className={`inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums font-semibold ${
                item.priceDelta < 0
                  ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                  : 'text-[#B45309] dark:text-[#FBBF24]'
              }`}
            >
              {item.priceDelta < 0 ? (
                <ArrowDownRight className="w-3 h-3" />
              ) : (
                <ArrowUpRight className="w-3 h-3" />
              )}
              {item.priceDelta > 0 ? `+${item.priceDelta}` : item.priceDelta}
            </span>
          )}
          <span
            className={`text-[11px] font-mono tabular-nums font-semibold ${stockColor}`}
          >
            {item.isDeleted
              ? tr('Removed', 'काढलेले')
              : `${localizeStock(item.stockStatus)} · ${item.stockQty}`}
          </span>
          {item.isLiveEvent && (
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wide text-[#1B5E3A] dark:text-[#4ADE80]">
              {tr('LIVE', 'थेट')}
            </span>
          )}
        </div>
      );

      if (item.product) {
        return (
          <button
            key={`${item.key}-${copySuffix}`}
            type="button"
            onClick={() => onSelectProduct(item.product!)}
            className="text-left hover:bg-[#F4F8F4] dark:hover:bg-[#18221C] transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-[#F4F8F4] dark:focus-visible:bg-[#18221C]"
            title={`${item.productName} — ${formatINR(item.price)} (${item.stockQty} ${tr(
              'available',
              'उपलब्ध'
            )})`}
          >
            {content}
          </button>
        );
      }

      return <div key={`${item.key}-${copySuffix}`}>{content}</div>;
    });

  return (
    <div
      aria-label={tr('Live Market Stock Ticker', 'थेट बाजार व साठा टिकर')}
      className="pt-4"
    >
      <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden">
        <div className="flex items-stretch">
          {/* Left Fixed Status Label */}
          <div className="shrink-0 flex items-center gap-2 px-3.5 py-2 bg-[#FBFBF9] dark:bg-[#18221C] border-r border-[#E4E6E0] dark:border-[#243329]">
            {liveConnected ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {tr('Live Market Stock', 'थेट बाजार साठा')}
                </span>
                <span className="sm:hidden">{tr('Live', 'थेट')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{tr('Syncing Feed', 'सिंक')}</span>
              </span>
            )}
          </div>

          {/* Scrolling / Interactive Ticker Viewport */}
          <div className="ticker-group flex-1 overflow-x-auto sm:overflow-hidden relative flex items-center">
            <div
              className={`animate-ticker-marquee ${
                paused ? 'ticker-paused' : ''
              }`}
            >
              <div className="flex items-center">{renderTrackItems('a')}</div>
              <div className="flex items-center" aria-hidden="true">
                {renderTrackItems('b')}
              </div>
            </div>
          </div>

          {/* Right Controls: Pause/Resume & Jump */}
          <div className="shrink-0 flex items-center gap-1 px-2 bg-[#FBFBF9] dark:bg-[#18221C] border-l border-[#E4E6E0] dark:border-[#243329]">
            <button
              type="button"
              onClick={() => setPaused((prev) => !prev)}
              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] hover:bg-[#EEF2ED] dark:hover:bg-[#1E2C23] transition-colors cursor-pointer"
              aria-label={
                paused
                  ? tr('Resume live ticker', 'टिकर सुरू करा')
                  : tr('Pause live ticker', 'टिकर थांबवा')
              }
              title={
                paused
                  ? tr('Resume ticker', 'सुरू करा')
                  : tr('Pause ticker', 'थांबवा')
              }
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            {onJumpToLiveStock && (
              <button
                type="button"
                onClick={onJumpToLiveStock}
                className="hidden md:inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#EEF2ED] dark:hover:bg-[#1E2C23] transition-colors cursor-pointer whitespace-nowrap"
              >
                {tr('Stock Board', 'साठा पहा')}
              </button>
            )}
          </div>
        </div>

        {/* Quiet Live Event Strip when real WebSocket change happened or showing sync clock */}
        {latestEvent && (
          <div className="px-3.5 py-1.5 border-t border-[#E4E6E0] dark:border-[#243329] bg-[#F4F8F4] dark:bg-[#16271D] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 text-[#1B5E3A] dark:text-[#4ADE80]">
              <span className="font-semibold">
                {tr('Counter Update:', 'काउंटर अपडेट:')}
              </span>
              <span className="font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {latestEvent.productName}
              </span>
              <span className="font-mono tabular-nums">
                {formatINR(latestEvent.price)} · {localizeStock(latestEvent.stockStatus)} (
                {latestEvent.stockQty} {tr('units', 'नग')})
              </span>
            </div>
            <span className="font-mono tabular-nums text-[#525E55] dark:text-[#A5B5AA]">
              {formatClock(latestEvent.timestamp || lastSyncedAt)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
