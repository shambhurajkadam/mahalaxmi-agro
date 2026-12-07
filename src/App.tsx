/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Home,
  MessageSquare,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { AlertsView } from './components/AlertsView';
import { CatalogView } from './components/CatalogView';
import { ChatView } from './components/ChatView';
import { HomeView } from './components/HomeView';
import { LanguageToggle } from './components/LanguageToggle';
import { AppUpdateBanner, OfflineIndicator, PWAInstallButton } from './components/PWAComponents';
import { PortalView } from './components/PortalView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ThemeToggle } from './components/ThemeToggle';
import { useLanguage } from './contexts/LanguageContext';
import { useAppUpdater } from './hooks/useAppUpdater';
import { useGpsLocation } from './hooks/useGpsLocation';
import type {
  AppView,
  BootstrapData,
  CropAlert,
  FarmerAuthProfile,
  MarketStockTickerEvent,
  Product,
  StaffMember,
  StockStatus,
} from './types';
import { apiRequest } from './utils/api';

const FARMER_TOKEN_STORAGE_KEY = 'mahalaxmi_farmer_token_v1';

export default function App() {
  const { tr } = useLanguage();
  const [view, setView] = useState<AppView>('home');
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Catalog filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [stockFilter, setStockFilter] = useState<StockStatus | 'all'>('all');

  // Detail & chat handoff state
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  const [selectedAlert, setSelectedAlert] = useState<CropAlert | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [farmerToken, setFarmerToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(FARMER_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [farmerProfile, setFarmerProfile] = useState<FarmerAuthProfile | null>(null);
  const [chatStaff, setChatStaff] = useState<StaffMember | null>(null);
  const [chatProduct, setChatProduct] = useState<Product | null>(null);
  const [chatSubject, setChatSubject] = useState('');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Live stock real-time WebSocket state
  const [liveStockConnected, setLiveStockConnected] = useState(false);
  const [lastStockSyncedAt, setLastStockSyncedAt] = useState('');
  const [recentStockProductIds, setRecentStockProductIds] = useState<number[]>([]);
  const [tickerEvents, setTickerEvents] = useState<MarketStockTickerEvent[]>([]);
  const productsRef = React.useRef<Product[]>([]);

  useEffect(() => {
    productsRef.current = data?.products || [];
  }, [data?.products]);

  const loadBootstrap = async () => {
    try {
      const res = await apiRequest<BootstrapData>('/api/bootstrap');
      setData(res);
      setLastStockSyncedAt(new Date().toISOString());
      setLoadError('');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to connect to store server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const refreshLiveStock = React.useCallback(async () => {
    try {
      const latestProducts = await apiRequest<Product[]>('/api/products');
      setData((prev) => (prev ? { ...prev, products: latestProducts } : prev));
      setModalProduct((prev) =>
        prev ? latestProducts.find((p) => p.id === prev.id) || prev : null
      );
      setLastStockSyncedAt(new Date().toISOString());
    } catch {
      // Ignore transient network errors during manual/reconnect sync
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, []);

  // Persistent storefront WebSocket for live stock updates with exponential backoff reconnect
  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryMs = 1000;
    let retryTimer: number | null = null;
    let hasConnectedOnce = false;

    const markRecentProduct = (productId: number) => {
      setRecentStockProductIds((prev) =>
        prev.includes(productId) ? prev : [...prev, productId]
      );
      window.setTimeout(() => {
        if (!closed) {
          setRecentStockProductIds((prev) => prev.filter((id) => id !== productId));
        }
      }, 10000);
    };

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

      ws.onopen = () => {
        if (closed) return;
        setLiveStockConnected(true);
        retryMs = 1000;
        if (hasConnectedOnce) {
          refreshLiveStock();
        }
        hasConnectedOnce = true;
      };

      ws.onmessage = (event) => {
        if (closed) return;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.type === 'product:created' && parsed.payload?.product) {
            const created: Product = parsed.payload.product;
            const nowIso = new Date().toISOString();
            setData((prev) => {
              if (!prev) return prev;
              if (prev.products.some((p) => p.id === created.id)) return prev;
              return { ...prev, products: [created, ...prev.products] };
            });
            const nextEvent: MarketStockTickerEvent = {
              id: `ws-${created.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              productId: created.id,
              productName: created.name,
              brand: created.brand,
              unit: created.unit,
              price: created.price,
              stockStatus: created.stockStatus,
              stockQty: created.stockQty,
              eventType: 'created',
              timestamp: String(parsed.payload?.timestamp || nowIso),
            };
            setTickerEvents((prev) => [nextEvent, ...prev].slice(0, 15));
            setLastStockSyncedAt(nowIso);
            markRecentProduct(created.id);
          } else if (
            (parsed.type === 'product:updated' || parsed.type === 'product:stock_updated') &&
            parsed.payload?.product
          ) {
            const updated: Product = parsed.payload.product;
            const nowIso = new Date().toISOString();
            const prevProduct = productsRef.current.find((p) => p.id === updated.id);
            setData((prev) => {
              if (!prev) return prev;
              const exists = prev.products.some((p) => p.id === updated.id);
              const nextProducts = exists
                ? prev.products.map((p) => (p.id === updated.id ? updated : p))
                : [updated, ...prev.products];
              return { ...prev, products: nextProducts };
            });
            const nextEvent: MarketStockTickerEvent = {
              id: `ws-${updated.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              productId: updated.id,
              productName: updated.name,
              brand: updated.brand,
              unit: updated.unit,
              price: updated.price,
              prevPrice: prevProduct?.price,
              stockStatus: updated.stockStatus,
              prevStockStatus: prevProduct?.stockStatus,
              stockQty: updated.stockQty,
              prevStockQty: prevProduct?.stockQty,
              eventType: parsed.type === 'product:stock_updated' ? 'stock_updated' : 'updated',
              timestamp: String(parsed.payload?.timestamp || nowIso),
            };
            setTickerEvents((prev) => [nextEvent, ...prev].slice(0, 15));
            setModalProduct((prev) => (prev && prev.id === updated.id ? updated : prev));
            setLastStockSyncedAt(nowIso);
            markRecentProduct(updated.id);
          } else if (parsed.type === 'product:deleted' && parsed.payload?.productId) {
            const deletedId = Number(parsed.payload.productId);
            const nowIso = new Date().toISOString();
            const prevProduct = productsRef.current.find((p) => p.id === deletedId);
            setData((prev) =>
              prev
                ? { ...prev, products: prev.products.filter((p) => p.id !== deletedId) }
                : prev
            );
            if (prevProduct) {
              const nextEvent: MarketStockTickerEvent = {
                id: `ws-${deletedId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                productId: deletedId,
                productName: prevProduct.name,
                brand: prevProduct.brand,
                unit: prevProduct.unit,
                price: prevProduct.price,
                prevPrice: prevProduct.price,
                stockStatus: 'out_of_stock',
                prevStockStatus: prevProduct.stockStatus,
                stockQty: 0,
                prevStockQty: prevProduct.stockQty,
                eventType: 'deleted',
                timestamp: String(parsed.payload?.timestamp || nowIso),
              };
              setTickerEvents((prev) => [nextEvent, ...prev].slice(0, 15));
            }
            setModalProduct((prev) => (prev && prev.id === deletedId ? null : prev));
            setLastStockSyncedAt(nowIso);
          }
        } catch {
          // Ignore non-JSON or unrelated WS messages
        }
      };

      ws.onclose = () => {
        if (closed) return;
        setLiveStockConnected(false);
        retryTimer = window.setTimeout(() => {
          retryMs = Math.min(15000, retryMs * 2);
          connect();
        }, retryMs);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [refreshLiveStock]);

  useEffect(() => {
    if (!farmerToken) {
      setFarmerProfile(null);
      return;
    }
    let cancelled = false;
    apiRequest<{ farmer: FarmerAuthProfile }>('/api/chat/farmer/me', {
      farmerToken,
    })
      .then((res) => {
        if (!cancelled) setFarmerProfile(res.farmer);
      })
      .catch(() => {
        if (!cancelled) {
          setFarmerToken(null);
          setFarmerProfile(null);
          try {
            window.localStorage.removeItem(FARMER_TOKEN_STORAGE_KEY);
          } catch {
            // Ignore
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [farmerToken]);

  const handleFarmerAuthSuccess = (token: string, farmer: FarmerAuthProfile) => {
    setFarmerToken(token);
    setFarmerProfile(farmer);
    try {
      window.localStorage.setItem(FARMER_TOKEN_STORAGE_KEY, token);
    } catch {
      // Ignore
    }
  };

  const handleFarmerSignOut = () => {
    setFarmerToken(null);
    setFarmerProfile(null);
    setGuestToken(null);
    try {
      window.localStorage.removeItem(FARMER_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const updater = useAppUpdater({ onRefreshAppData: loadBootstrap });
  const gps = useGpsLocation();

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const handleMarkNotificationRead = async (id: number) => {
    if (id === -999) {
      await updater.applyUpdate();
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            notifications: prev.notifications.map((n) =>
              n.id === id ? { ...n, isRead: true } : n
            ),
          }
        : prev
    );
    await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' }).catch(
      () => {}
    );
  };

  const effectiveNotifications = React.useMemo(() => {
    const base = (data?.notifications || []).filter(
      (n) => n.linkTarget !== 'update'
    );
    if (!updater.hasPendingUpdate) {
      return base;
    }
    return [
      {
        id: -999,
        audience: 'all' as const,
        title: tr(
          `Update Available: v${updater.latestVersion} (Current: v${updater.currentVersion})`,
          `नवीन अपडेट उपलब्ध: v${updater.latestVersion} (सध्याची आवृत्ती: v${updater.currentVersion})`
        ),
        message: updater.isOnline
          ? tr(
              `${updater.updateNotes} Tap here to update now.`,
              `${updater.updateNotes} आता अपडेट करण्यासाठी येथे टॅप करा.`
            )
          : tr(
              `You are running an older version. Connect to Wi-Fi or Internet to auto-update.`,
              `तुम्ही जुनी आवृत्ती वापरत आहात. ऑटो-अपडेटसाठी Wi-Fi किंवा इंटरनेटशी जोडा.`
            ),
        type: 'system' as const,
        linkTarget: 'update',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      ...base,
    ];
  }, [
    data?.notifications,
    updater.hasPendingUpdate,
    updater.latestVersion,
    updater.currentVersion,
    updater.isOnline,
    updater.updateNotes,
    tr,
  ]);

  const navigateTo = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const relatedForModal = modalProduct && data
    ? data.products
        .filter(
          (p) =>
            p.categoryId === modalProduct.categoryId && p.id !== modalProduct.id
        )
        .slice(0, 4)
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-[#FBFBF9] dark:bg-[#0F1411] text-[#18201B] dark:text-[#F1F5F2] transition-colors">
      {quotaExceeded && (
        <div className="bg-amber-50 dark:bg-amber-950/80 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-amber-200 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strictly 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#FBFBF9]/95 dark:bg-[#131B16]/95 backdrop-blur-md border-b border-[#E4E6E0] dark:border-[#243129]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-5 lg:gap-7">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="font-display text-sm sm:text-lg font-bold tracking-tight text-[#18201B] dark:text-[#F1F5F2] whitespace-nowrap shrink-0 cursor-pointer text-left max-w-[170px] sm:max-w-none truncate"
          >
            {tr('Mahalaxmi Agro Services', 'महालक्ष्मी ॲग्रो सर्व्हिसेस')}
          </button>

          {/* Zone 2: 5 Single-line Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-[#525E55] dark:text-[#A5B5AA]"
          >
            {(
              [
                { id: 'home', label: tr('Home', 'मुख्यपृष्ठ') },
                { id: 'catalog', label: tr('Catalog', 'उत्पादने') },
                { id: 'alerts', label: tr('Crop Alerts', 'पीक सूचना') },
                { id: 'chat', label: tr('Team Chat', 'चर्चा') },
                { id: 'portal', label: tr('Staff Portal', 'पोर्टल') },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === item.id
                    ? 'text-[#18201B] dark:text-[#F1F5F2] border-[#1B5E3A] dark:border-[#4ADE80] font-semibold'
                    : 'border-transparent hover:text-[#18201B] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Language Toggle + Theme Toggle + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle />
            <ThemeToggle />
            <button
              type="button"
              onClick={() => navigateTo('chat')}
              className="hidden sm:inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1B5E3A] text-xs font-medium text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Ask Agronomist', 'तज्ज्ञांशी बोला')}
            </button>
          </div>
        </div>
      </header>

      <AppUpdateBanner updater={updater} />

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        {loading ? (
          <div className="py-20 space-y-6">
            <div className="h-8 w-72 rounded bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="h-64 rounded-xl bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
              <div className="h-64 rounded-xl bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
              <div className="h-64 rounded-xl bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
            </div>
          </div>
        ) : loadError || !data ? (
          <div className="py-16 max-w-md mx-auto text-center space-y-4">
            <p className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('Unable to load Kendra catalog', 'कृषी केंद्र माहिती लोड होऊ शकली नाही')}
            </p>
            <p className="text-sm text-[#525E55] dark:text-[#A5B5AA]">{loadError}</p>
            <button
              type="button"
              onClick={loadBootstrap}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#1B5E3A] text-sm font-medium text-white cursor-pointer"
            >
              {tr('Retry Connection', 'पुन्हा प्रयत्न करा')}
            </button>
          </div>
        ) : (
          <>
            {view === 'home' && (
              <HomeView
                categories={data.categories}
                products={data.products}
                alerts={data.alerts}
                team={data.team}
                gallery={data.gallery}
                notifications={effectiveNotifications}
                settings={data.settings}
                updater={updater}
                gps={gps}
                liveStockConnected={liveStockConnected}
                lastStockSyncedAt={lastStockSyncedAt}
                recentStockProductIds={recentStockProductIds}
                tickerEvents={tickerEvents}
                onRefreshLiveStock={refreshLiveStock}
                onNavigate={navigateTo}
                onOpenCatalogWithStock={(status) => {
                  setStockFilter(status);
                  setSelectedCategoryId(null);
                  setSearchQuery('');
                  navigateTo('catalog');
                }}
                onSearchCatalog={(q) => {
                  setSearchQuery(q);
                  setSelectedCategoryId(null);
                  navigateTo('catalog');
                }}
                onSelectCategory={(catId) => {
                  setSelectedCategoryId(catId);
                  setSearchQuery('');
                  navigateTo('catalog');
                }}
                onSelectProduct={(p) => setModalProduct(p)}
                onEnquireProduct={(p) => {
                  setChatProduct(p);
                  setChatStaff(null);
                  setChatSubject('');
                  navigateTo('chat');
                }}
                onSelectAlert={(a) => {
                  setSelectedAlert(a);
                  navigateTo('alerts');
                }}
                onStartChatWithStaff={(member) => {
                  setChatStaff(member);
                  setChatProduct(null);
                  setChatSubject('');
                  navigateTo('chat');
                }}
                onMarkNotificationRead={handleMarkNotificationRead}
                onConsultWeather={(summary) => {
                  setChatStaff(
                    data.team.find((t) => t.specialty.includes('Crop')) ||
                      data.team[0] ||
                      null
                  );
                  setChatProduct(null);
                  setChatSubject(summary);
                  navigateTo('chat');
                }}
                onConsultSoil={(topic) => {
                  setChatStaff(
                    data.team.find((t) => t.specialty.toLowerCase().includes('soil') || t.specialty.includes('Crop')) ||
                      data.team[0] ||
                      null
                  );
                  setChatProduct(null);
                  setChatSubject(topic);
                  navigateTo('chat');
                }}
              />
            )}

            {view === 'catalog' && (
              <CatalogView
                categories={data.categories}
                products={data.products}
                searchQuery={searchQuery}
                selectedCategoryId={selectedCategoryId}
                stockFilter={stockFilter}
                liveStockConnected={liveStockConnected}
                lastStockSyncedAt={lastStockSyncedAt}
                recentStockProductIds={recentStockProductIds}
                onRefreshLiveStock={refreshLiveStock}
                onSearchChange={setSearchQuery}
                onCategoryChange={setSelectedCategoryId}
                onStockFilterChange={setStockFilter}
                onSelectProduct={(p) => setModalProduct(p)}
              />
            )}

            {view === 'alerts' && (
              <AlertsView
                alerts={data.alerts}
                selectedAlert={selectedAlert}
                gps={gps}
                onSelectAlert={setSelectedAlert}
                onConsultAlert={(a) => {
                  setChatStaff(data.team.find((t) => t.specialty.includes('Crop')) || data.team[0] || null);
                  setChatProduct(null);
                  setChatSubject(
                    `Question regarding "${a.title}" (${a.crop}): `
                  );
                  navigateTo('chat');
                }}
              />
            )}

            {view === 'chat' && (
              <ChatView
                team={data.team}
                products={data.products}
                guestToken={guestToken}
                farmerToken={farmerToken}
                farmerProfile={farmerProfile}
                gps={gps}
                onGuestTokenChange={setGuestToken}
                onFarmerAuthSuccess={handleFarmerAuthSuccess}
                onFarmerSignOut={handleFarmerSignOut}
                preselectedStaff={chatStaff}
                preselectedProduct={chatProduct}
                prefilledSubject={chatSubject}
                onClearPreselection={() => {
                  setChatStaff(null);
                  setChatProduct(null);
                  setChatSubject('');
                }}
              />
            )}

            {view === 'portal' && (
              <PortalView
                categories={data.categories}
                products={data.products}
                alerts={data.alerts}
                team={data.team}
                gallery={data.gallery}
                settings={data.settings}
                gps={gps}
                onRefreshStorefront={loadBootstrap}
              />
            )}
          </>
        )}
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-[#E4E6E0] dark:border-[#243129] bg-white dark:bg-[#131B16]">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-6 flex items-center justify-between text-xs text-[#525E55] dark:text-[#A5B5AA]">
          <span>
            &copy; {new Date().getFullYear()}{' '}
            {tr(
              'Mahalaxmi Agro Services · Agricultural Inputs & Farm Supplies',
              'महालक्ष्मी ॲग्रो सर्व्हिसेस · शेती निविष्ठा व शेती साहित्य'
            )}
          </span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              className="hover:text-[#18201B] dark:hover:text-white cursor-pointer"
            >
              {tr('Catalog', 'उत्पादने')}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('alerts')}
              className="hover:text-[#18201B] dark:hover:text-white cursor-pointer"
            >
              {tr('Crop Alerts', 'पीक सूचना')}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('chat')}
              className="hover:text-[#18201B] dark:hover:text-white cursor-pointer"
            >
              {tr('Team Chat', 'चर्चा')}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('portal')}
              className="hover:text-[#18201B] dark:hover:text-white cursor-pointer"
            >
              {tr('Owner & Staff Portal', 'मालक व कर्मचारी पोर्टल')}
            </button>
            <PWAInstallButton variant="link" />
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb Zone Ergonomics, <= 15% height) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-[#131B16]/95 backdrop-blur-md border-t border-[#E4E6E0] dark:border-[#243129] grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'home', label: tr('Home', 'मुख्यपृष्ठ'), Icon: Home },
            { id: 'catalog', label: tr('Catalog', 'उत्पादने'), Icon: Package },
            { id: 'alerts', label: tr('Alerts', 'सूचना'), Icon: AlertTriangle },
            { id: 'chat', label: tr('Chat', 'चर्चा'), Icon: MessageSquare },
            { id: 'portal', label: tr('Portal', 'पोर्टल'), Icon: ShieldCheck },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigateTo(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active
                  ? 'text-[#1B5E3A] dark:text-[#6EE7B7] font-semibold'
                  : 'text-[#525E55] dark:text-[#9BB0A1]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] tracking-tight">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Product Detail Modal */}
      {modalProduct && data && (
        <ProductDetailModal
          product={modalProduct}
          categories={data.categories}
          relatedProducts={relatedForModal}
          onClose={() => setModalProduct(null)}
          onSelectProduct={(p) => setModalProduct(p)}
          onEnquireChat={(p) => {
            setModalProduct(null);
            setChatProduct(p);
            setChatStaff(null);
            setChatSubject('');
            navigateTo('chat');
          }}
        />
      )}

      <OfflineIndicator hasPendingUpdate={updater.hasPendingUpdate} />
    </div>
  );
}
