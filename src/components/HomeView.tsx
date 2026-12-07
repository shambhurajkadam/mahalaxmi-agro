import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Clock,
  Crosshair,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Sprout,
} from 'lucide-react';
import type {
  AppNotification,
  AppView,
  Category,
  CropAlert,
  MarketStockTickerEvent,
  Product,
  ShopGalleryItem,
  StaffMember,
  StockStatus,
  WeatherForecastResponse,
} from '../types';
import {
  formatAlertTypeLabel,
  formatINR,
  formatStockLabel,
} from '../utils/api';
import type { AppUpdaterState, AutoUpdateMode } from '../hooks/useAppUpdater';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import { useLanguage } from '../contexts/LanguageContext';
import { SHOP } from '../shop';
import { CropGrowthProgressChart } from './CropGrowthProgressChart';
import { FertilizerDosageCalculator } from './FertilizerDosageCalculator';
import { GrowthStageTracker } from './GrowthStageTracker';
import { HarvestYieldEstimator } from './HarvestYieldEstimator';
import { LiveAgriSearchCard } from './LiveAgriSearchCard';
import { LiveMarketStockTicker } from './LiveMarketStockTicker';
import { LiveStockViewCard } from './LiveStockViewCard';
import { NearbyDealersCard } from './NearbyDealersCard';
import { DownloadAppSection, PWAInstallButton } from './PWAComponents';
import { SafeImage } from './SafeImage';
import { SeasonalPlantingCalendar } from './SeasonalPlantingCalendar';
import { SoilHealthCard } from './SoilHealthCard';
import { WeatherAdvisoryCard } from './WeatherAdvisoryCard';
import { WeatherTrendChart } from './WeatherTrendChart';

interface HomeViewProps {
  categories: Category[];
  products: Product[];
  alerts: CropAlert[];
  team: StaffMember[];
  gallery: ShopGalleryItem[];
  notifications: AppNotification[];
  settings: Record<string, string>;
  updater?: AppUpdaterState;
  gps?: GpsLocationState;
  liveStockConnected: boolean;
  lastStockSyncedAt: string;
  recentStockProductIds: number[];
  tickerEvents: MarketStockTickerEvent[];
  onRefreshLiveStock: () => Promise<void>;
  onNavigate: (view: AppView) => void;
  onOpenCatalogWithStock: (status: StockStatus | 'all') => void;
  onSearchCatalog: (query: string) => void;
  onSelectCategory: (categoryId: number) => void;
  onSelectProduct: (product: Product) => void;
  onEnquireProduct: (product: Product) => void;
  onSelectAlert: (alert: CropAlert) => void;
  onStartChatWithStaff: (staff: StaffMember) => void;
  onMarkNotificationRead: (id: number) => void;
  onConsultWeather?: (summary: string) => void;
  onConsultSoil?: (topic: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  categories,
  products,
  alerts,
  team,
  gallery,
  notifications,
  settings,
  updater,
  gps,
  liveStockConnected,
  lastStockSyncedAt,
  recentStockProductIds,
  tickerEvents,
  onRefreshLiveStock,
  onNavigate,
  onOpenCatalogWithStock,
  onSearchCatalog,
  onSelectCategory,
  onSelectProduct,
  onEnquireProduct,
  onSelectAlert,
  onStartChatWithStaff,
  onMarkNotificationRead,
  onConsultWeather,
  onConsultSoil,
}) => {
  const { tr, localizeStock, localizeAlertType, localizeCategoryName } = useLanguage();
  // Marathi shows the Marathi address unless the owner has typed a different address in Settings.
  const shopAddress =
    settings.address && settings.address !== SHOP.addressEn
      ? settings.address
      : tr(SHOP.addressEn, SHOP.addressMr);
  const [searchInput, setSearchInput] = useState('');
  const [productTab, setProductTab] = useState<'featured' | 'new'>('featured');
  const [notifOpen, setNotifOpen] = useState(false);
  const [weatherSnapshot, setWeatherSnapshot] = useState<{
    weather: WeatherForecastResponse | null;
    loading: boolean;
    error: string;
  }>({
    weather: null,
    loading: true,
    error: '',
  });

  const activeAlerts = alerts.filter((a) => a.status === 'active');
  const topAlert = activeAlerts[0] || alerts[0];

  const featuredProducts = products.filter((p) => p.isFeatured).slice(0, 6);
  const newProducts = products.filter((p) => p.isNew).slice(0, 6);
  const visibleProducts =
    productTab === 'featured'
      ? featuredProducts.length > 0
        ? featuredProducts
        : products.slice(0, 6)
      : newProducts.length > 0
      ? newProducts
      : products.slice(0, 6);

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchCatalog(searchInput);
  };

  return (
    <div className="space-y-14 pb-20 md:pb-16">
      {/* 0. Real-Time WebSocket Market & Stock Ticker */}
      <LiveMarketStockTicker
        products={products}
        tickerEvents={tickerEvents}
        liveConnected={liveStockConnected}
        lastSyncedAt={lastStockSyncedAt}
        onSelectProduct={onSelectProduct}
        onJumpToLiveStock={() =>
          document.getElementById('live-stock-board')?.scrollIntoView({ behavior: 'smooth' })
        }
      />

      {/* 1. Hero Storefront Split & Utility Search Bar */}
      <section className="!mt-6 sm:!mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6 py-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]">
                  <Sprout className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                  <span>
                    {tr(
                      settings.tagline || 'Fertilizers, pesticides, seeds and farm supplies',
                      'खते, औषधे, बियाणे व शेती साहित्य'
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2 relative">
                  <PWAInstallButton variant="compact" />
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1A241E] transition-colors cursor-pointer"
                    aria-label={tr('Open notifications', 'सूचना पहा')}
                  >
                    <Bell className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                    {unreadNotifCount > 0 && (
                      <span className="ml-1.5 font-mono tabular-nums text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 top-12 z-40 w-80 sm:w-96 rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] shadow-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-[#E4E6E0] dark:border-[#243329] pb-2">
                        <span className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                          {tr('Kendra Notifications', 'केंद्र सूचना')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
                        >
                          {tr('Close', 'बंद करा')}
                        </button>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] py-3">
                          {tr('No new announcements right now.', 'सध्या कोणत्याही नवीन सूचना नाहीत.')}
                        </p>
                      ) : (
                        <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E6E0] dark:divide-[#243329]">
                          {notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                onMarkNotificationRead(n.id);
                                setNotifOpen(false);
                                if (n.linkTarget === 'update') {
                                  updater?.applyUpdate();
                                } else if (n.linkTarget.startsWith('alert')) {
                                  onNavigate('alerts');
                                }
                              }}
                              className="w-full text-left py-2.5 hover:bg-[#FBFBF9] dark:hover:bg-[#18221C] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-semibold ${
                                    n.linkTarget === 'update'
                                      ? 'text-[#92400E] dark:text-[#FBBF24]'
                                      : 'text-[#18201B] dark:text-[#F1F5F2]'
                                  }`}
                                >
                                  {n.title}
                                </span>
                                {!n.isRead && (
                                  <span
                                    className={`text-[11px] font-medium shrink-0 ${
                                      n.linkTarget === 'update'
                                        ? 'text-[#B45309] dark:text-[#FBBF24]'
                                        : 'text-[#1B5E3A] dark:text-[#4ADE80]'
                                    }`}
                                  >
                                    {n.linkTarget === 'update'
                                      ? tr('Update', 'अपडेट')
                                      : tr('New', 'नवीन')}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-[#525E55] dark:text-[#A5B5AA] line-clamp-2">
                                {n.message}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}

                      {updater && (
                        <div className="pt-2.5 border-t border-[#E4E6E0] dark:border-[#243329] space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
                            <span className="font-mono">
                              {tr('App', 'ॲप')} v{updater.currentVersion}
                              {updater.hasPendingUpdate
                                ? ` → v${updater.latestVersion} ${tr('ready', 'तयार')}`
                                : ` (${tr('Up to date', 'अद्ययावत')})`}
                            </span>
                            <button
                              type="button"
                              disabled={!updater.isOnline || updater.isChecking}
                              onClick={() => updater.checkForUpdates()}
                              className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline disabled:opacity-50 cursor-pointer"
                            >
                              {updater.isChecking
                                ? tr('Checking...', 'तपासत आहे...')
                                : tr('Check Now', 'आता तपासा')}
                            </button>
                          </div>
                          <select
                            value={updater.autoUpdateMode}
                            onChange={(e) =>
                              updater.setAutoUpdateMode(e.target.value as AutoUpdateMode)
                            }
                            aria-label={tr('Auto-update preference', 'ऑटो-अपडेट प्राधान्य')}
                            className="w-full min-h-[34px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-2.5 text-[11px] text-[#18201B] dark:text-[#F1F5F2]"
                          >
                            <option value="all">
                              {tr('Auto-update on Wi-Fi & Internet', 'Wi-Fi व इंटरनेटवर ऑटो-अपडेट')}
                            </option>
                            <option value="wifi_only">
                              {tr('Auto-update on Wi-Fi Only', 'फक्त Wi-Fi वर ऑटो-अपडेट')}
                            </option>
                            <option value="manual">
                              {tr('Notify Only (Manual Update)', 'फक्त सूचना (मॅन्युअल अपडेट)')}
                            </option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#18201B] dark:text-[#F1F5F2] leading-[1.12]">
                {tr(
                  'Seeds, Fertilizers & Crop Protection',
                  'बियाणे, खते व पीक संरक्षण'
                )}
              </h1>

              <p className="text-base text-[#525E55] dark:text-[#A5B5AA] leading-relaxed max-w-xl">
                {tr(
                  `${settings.shopName || 'Mahalaxmi Agro Services'} supplies farmers with fertilizers, pesticides, seeds and farm supplies. Check what is in stock and call or WhatsApp the shop.`,
                  'महालक्ष्मी ॲग्रो सर्व्हिसेस शेतकऱ्यांसाठी खते, कीटकनाशके, बियाणे व शेती साहित्य पुरवते. कोणता माल उपलब्ध आहे ते पहा आणि दुकानाला फोन किंवा WhatsApp करा.'
                )}
              </p>
            </div>

            <div className="space-y-4">
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <label htmlFor="home-product-search" className="sr-only">
                  {tr('Search products', 'उत्पादने शोधा')}
                </label>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#525E55] dark:text-[#A5B5AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="home-product-search"
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={tr(
                      'Search seeds, NPK fertilizers, brass valves, sprays...',
                      'बियाणे, NPK खते, ठिबक व्हॉल्व्ह, फवारणी औषधे शोधा...'
                    )}
                    className="w-full min-h-[46px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] pl-10 pr-4 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A] dark:focus:border-[#4ADE80]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[46px] rounded-lg bg-[#1B5E3A] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Search Catalog', 'उत्पादने शोधा')}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                <span>
                  {categories.length} {tr('Input Categories', 'निविष्ठा विभाग')}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeAlerts.length} {tr('Active Crop Advisories', 'सक्रिय पीक सूचना')}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {team.length} {tr('Specialists Available', 'तज्ज्ञ उपलब्ध')}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('live-stock-board')
                      ?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
                >
                  {products.filter((p) => p.stockStatus !== 'out_of_stock').length}{' '}
                  {tr('Items Live in Stock ↓', 'उत्पादने थेट साठ्यात ↓')}
                </button>
                {weatherSnapshot.weather && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                      {weatherSnapshot.weather.location.name}:{' '}
                      {Math.round(weatherSnapshot.weather.current.tempC)}°C ·{' '}
                      {tr('Rain', 'पाऊस')} {weatherSnapshot.weather.current.rainProbPct}%
                    </span>
                  </>
                )}
              </div>

              {gps && (
                <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Crosshair
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        gps.status === 'active'
                          ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                          : gps.status === 'denied' || gps.status === 'error'
                          ? 'text-[#B91C1C] dark:text-[#F87171]'
                          : 'text-[#525E55] dark:text-[#A5B5AA]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                        {gps.status === 'active' && gps.place
                          ? `${tr('GPS Active', 'GPS सुरू')}: ${gps.place.shortName}`
                          : gps.status === 'locating'
                          ? tr('Detecting your GPS field location...', 'तुमचे GPS शेत स्थान शोधत आहे...')
                          : gps.status === 'denied' || gps.status === 'error'
                          ? tr('GPS Access Unavailable', 'GPS उपलब्ध नाही')
                          : tr('GPS Field Location Access (Optional)', 'GPS शेत स्थान प्रवेश (ऐच्छिक)')}
                      </p>
                      <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA] truncate">
                        {gps.error
                          ? gps.error
                          : gps.status === 'active' && gps.coords
                          ? `${gps.coords.lat.toFixed(4)}, ${gps.coords.lng.toFixed(4)} · ${tr(
                              'Used for local weather, nearby alerts & chat',
                              'स्थानिक हवामान, जवळच्या सूचना व चर्चेसाठी उपयुक्त'
                            )}`
                          : tr(
                              'Turn on GPS for automatic field weather, nearby crop alerts, and village fill.',
                              'स्थानिक हवामान, जवळच्या पीक सूचना व गाव भरण्यासाठी GPS सुरू करा.'
                            )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {gps.enabled ? (
                      <>
                        <button
                          type="button"
                          onClick={() => gps.refreshGps()}
                          disabled={gps.status === 'locating'}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-2.5 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] disabled:opacity-50 cursor-pointer"
                          title={tr('Refresh GPS coordinates', 'GPS स्थान पुन्हा तपासा')}
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] ${
                              gps.status === 'locating' ? 'animate-spin' : ''
                            }`}
                          />
                          <span>{tr('Refresh', 'रिफ्रेश')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => gps.disableGps()}
                          className="min-h-[34px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-2.5 text-xs font-medium text-[#525E55] dark:text-[#A5B5AA] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:border-[#FCA5A5] cursor-pointer"
                        >
                          {tr('Turn Off', 'बंद करा')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => gps.enableGps()}
                        disabled={gps.permissionState === 'unsupported'}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-3 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white dark:hover:bg-[#1B5E3A] dark:hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>{tr('Enable GPS', 'GPS सुरू करा')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-64 sm:h-80 lg:h-full min-h-[300px] rounded-xl overflow-hidden border border-[#E4E6E0] dark:border-[#243329] bg-[#EEF2ED] dark:bg-[#18221C]">
              <SafeImage
                src="/src/assets/images/mahalaxmi_shop_shelves.jpg"
                alt="Inside Mahalaxmi Agro Services, Wathar Phata"
                fallbackLabel="Mahalaxmi Agro Services"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 text-white">
                <p className="text-xs text-white/85">
                  {shopAddress}
                </p>
                {settings.hours && (
                  <p className="text-sm font-semibold mt-0.5">{settings.hours}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Latest Crop Alert Priority Strip */}
      {topAlert && (
        <section aria-label={tr('Latest Crop Alert', 'ताजी पीक सूचना')}>
          <div className="rounded-xl border border-[#E7C89C] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{tr('Latest Crop Alert', 'ताजी पीक सूचना')}</span>
                <span aria-hidden="true">·</span>
                <span>{localizeAlertType(topAlert.alertType) || formatAlertTypeLabel(topAlert.alertType)}</span>
                <span aria-hidden="true">·</span>
                <span>{topAlert.crop}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{topAlert.alertDate}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {topAlert.title}
              </h2>
              <p className="text-sm text-[#525E55] dark:text-[#E5D3BD] line-clamp-2">{topAlert.advisory}</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectAlert(topAlert)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#92400E] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#78350F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{tr('Read Advisory', 'सल्ला वाचा')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* 2A-2. Live Google Search Grounded Mandi, Scheme & Advisory Lookup */}
      <LiveAgriSearchCard gps={gps} onConsultTopic={onConsultWeather} />

      {/* 2B. Local Field Weather & 7-Day D3 Climate Trend Side-by-Side */}
      <section aria-label="Local Field Weather and 7-Day Climate Trend">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          <div className="xl:col-span-7">
            <WeatherAdvisoryCard
              gps={gps}
              onConsultWeather={onConsultWeather}
              onWeatherStateChange={setWeatherSnapshot}
            />
          </div>
          <div className="xl:col-span-5">
            <WeatherTrendChart
              daily={weatherSnapshot.weather?.daily || []}
              locationName={weatherSnapshot.weather?.location.name || 'Wathar Phata, Satara'}
              loading={weatherSnapshot.loading}
              error={weatherSnapshot.error}
            />
          </div>
        </div>
      </section>

      {/* 2C. Regional Crop Growth Progress Visualization (Recharts) */}
      <CropGrowthProgressChart
        gps={gps}
        onSearchCatalog={onSearchCatalog}
        onConsultCrop={onConsultWeather}
      />

      {/* 2C-2. Location-Aware Seasonal Planting Calendar */}
      <SeasonalPlantingCalendar
        gps={gps}
        onSearchCatalog={onSearchCatalog}
        onConsultCrop={onConsultWeather}
      />

      {/* 2D. Interactive Crop Growth Stage Tracker */}
      <GrowthStageTracker
        products={products}
        onSelectProduct={onSelectProduct}
        onSearchCatalog={onSearchCatalog}
        onConsultStage={onConsultWeather}
      />

      {/* 2E. NPK Fertilizer Dosage Calculator */}
      <FertilizerDosageCalculator
        products={products}
        onSelectProduct={onSelectProduct}
        onSearchCatalog={onSearchCatalog}
        onConsultFertilizer={onConsultWeather}
      />

      {/* 2E-2. Seasonal Harvest Yield Estimator */}
      <HarvestYieldEstimator
        products={products}
        onSelectProduct={onSelectProduct}
        onSearchCatalog={onSearchCatalog}
        onConsultYield={onConsultWeather}
      />

      {/* 2F. Seasonal & Crop-Cycle Soil Health Practices */}
      <SoilHealthCard
        onSearchCatalog={onSearchCatalog}
        onConsultSoil={onConsultSoil || onConsultWeather}
      />

      {/* 2G. Live View Stock Board for Farmers */}
      <LiveStockViewCard
        categories={categories}
        products={products}
        liveConnected={liveStockConnected}
        lastSyncedAt={lastStockSyncedAt}
        recentProductIds={recentStockProductIds}
        onRefreshStock={onRefreshLiveStock}
        onSelectProduct={onSelectProduct}
        onEnquireProduct={onEnquireProduct}
        onOpenCatalogWithStock={onOpenCatalogWithStock}
      />

      {/* 3. All 12 Categories Grid */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('Shop by Category', 'विभागानुसार खरेदी')}
            </h2>
            <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
              {tr(
                'Browse fertilizers, crop protection, certified seeds, irrigation, and tools.',
                'खते, पीक संरक्षण, प्रमाणित बियाणे, ठिबक सिंचन व शेती अवजारे पहा.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="text-sm font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tr('View All Products', 'सर्व उत्पादने पहा')}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {categories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className="group text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 hover:border-[#1B5E3A]/50 dark:hover:border-[#4ADE80]/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm sm:text-base font-semibold text-[#18201B] dark:text-[#F1F5F2] group-hover:text-[#1B5E3A] dark:group-hover:text-[#4ADE80] transition-colors">
                    {localizeCategoryName(cat.name)}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#707D73] dark:text-[#8E9F94] group-hover:text-[#1B5E3A] dark:group-hover:text-[#4ADE80] shrink-0 mt-0.5" />
                </div>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-2 line-clamp-1">
                  {count}{' '}
                  {tr(count === 1 ? 'item' : 'items', 'उत्पादने')} · {cat.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Featured Products & New Products Showcase */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {productTab === 'featured'
                ? tr('Featured Products', 'खास उत्पादने')
                : tr('New Arrivals', 'नवीन उत्पादने')}
            </h2>
            <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
              {tr(
                'Verified stock with clear dosage instructions and safety precautions.',
                'योग्य प्रमाण व सुरक्षित वापर माहितीसह खात्रीशीर साठा.'
              )}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329] self-start">
            <button
              type="button"
              onClick={() => setProductTab('featured')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                productTab === 'featured'
                  ? 'bg-white dark:bg-[#131B16] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {tr('Featured Products', 'खास उत्पादने')}
            </button>
            <button
              type="button"
              onClick={() => setProductTab('new')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                productTab === 'new'
                  ? 'bg-white dark:bg-[#131B16] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {tr('New Products', 'नवीन उत्पादने')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleProducts.map((product) => {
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
                      <span className={`font-medium shrink-0 ${stockColor}`}>
                        {localizeStock(product.stockStatus) || formatStockLabel(product.stockStatus)} (
                        {product.stockQty})
                      </span>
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
                      {tr('View Details', 'तपशील पहा')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Latest Pesticide & Crop Alerts */}
      <section className="space-y-5 pt-4 border-t border-[#E4E6E0] dark:border-[#243329]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('Latest Pesticide & Crop Alerts', 'ताज्या कीटकनाशक व पीक सूचना')}
            </h2>
            <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
              {tr(
                'Regional pest advisories, spray weather warnings, and pesticide safety protocols.',
                'स्थानिक कीड सल्ला, फवारणी हवामान इशारे व सुरक्षितता नियम.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="text-sm font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tr('All Advisories', 'सर्व सूचना पहा')}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeAlerts.slice(0, 4).map((alert) => (
            <button
              key={alert.id}
              type="button"
              onClick={() => onSelectAlert(alert)}
              className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A]/50 dark:hover:border-[#4ADE80]/50 transition-colors cursor-pointer flex gap-4 items-start"
            >
              <div className="w-24 h-24 rounded-lg overflow-hidden bg-[#F3F4F1] dark:bg-[#18221C] shrink-0 hidden sm:block">
                <SafeImage
                  src={alert.imageUrl}
                  alt={alert.title}
                  fallbackLabel={alert.crop}
                />
              </div>
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  <span className="font-semibold text-[#B45309] dark:text-[#FBBF24]">
                    {localizeAlertType(alert.alertType) || formatAlertTypeLabel(alert.alertType)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{alert.crop}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{alert.alertDate}</span>
                </div>
                <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2] line-clamp-2">
                  {alert.title}
                </h3>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] line-clamp-2">
                  {tr('Villages', 'गावे')}: {alert.villages}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 6. Chat With Our Team */}
      <section className="space-y-5 pt-4 border-t border-[#E4E6E0] dark:border-[#243329]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr('Chat With Our Team', 'आमच्या तज्ज्ञांशी बोला')}
            </h2>
            <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
              {tr(
                'Create a quick Farmer ID & password once, then message crop specialists directly with field photos.',
                'एकदा शेतकरी आयडी व पासवर्ड तयार करा आणि पिकांचे फोटो पाठवून थेट तज्ज्ञांचा सल्ला घ्या.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="text-sm font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tr('Open Chat Center', 'चर्चा केंद्र उघडा')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {team.map((member) => {
            const availColor =
              member.availability === 'available'
                ? 'text-[#1B5E3A] dark:text-[#4ADE80]'
                : member.availability === 'busy'
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : 'text-[#707D73] dark:text-[#8E9F94]';

            const availLabel =
              member.availability === 'available'
                ? tr('Available', 'उपलब्ध')
                : member.availability === 'busy'
                ? tr('Busy', 'व्यस्त')
                : tr('Offline', 'ऑफलाइन');

            return (
              <div
                key={member.id}
                className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-full overflow-hidden bg-[#EEF2ED] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329] shrink-0">
                      <SafeImage
                        src={member.photoUrl}
                        alt={member.fullName}
                        fallbackLabel={member.fullName}
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2] truncate">
                        {member.fullName}
                      </h3>
                      <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] truncate">{member.specialty}</p>
                      <p className={`text-xs font-medium mt-0.5 ${availColor}`}>
                        {availLabel}
                      </p>
                    </div>
                  </div>
                  {member.bio && (
                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] leading-relaxed line-clamp-2">
                      {member.bio}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onStartChatWithStaff(member)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white dark:hover:bg-[#1B5E3A] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>
                    {tr(
                      `Chat With ${member.fullName.split(' ')[0]}`,
                      `${member.fullName.split(' ')[0]} यांच्याशी बोला`
                    )}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6B. Find Nearby Authorized Dealers (Google Maps) */}
      <NearbyDealersCard gps={gps} />

      {/* 6C. Download Mobile & Desktop App (PWA) */}
      <DownloadAppSection currentVersion={updater?.currentVersion} />

      {/* 7. Shop Gallery & Kendra Information */}
      <section className="space-y-6 pt-6 border-t border-[#E4E6E0] dark:border-[#243329]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                settings.shopName || SHOP.nameEn,
                SHOP.nameMr
              )}
            </h2>
            <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
              {tr(
                'Agricultural inputs for farmers around Wathar Phata: fertilizers, pesticides, seeds and farm supplies.',
                'वाठार फाटा परिसरातील शेतकऱ्यांसाठी खते, कीटकनाशके, बियाणे व शेती साहित्य.'
              )}
            </p>
            <div className="space-y-2.5 text-sm text-[#354039] dark:text-[#D5DFD8] pt-2">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                <span>
                  {shopAddress}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                <span className="font-mono tabular-nums">
                  {settings.phone || SHOP.phone}
                </span>
              </div>
              {settings.hours && (
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                  <span>{settings.hours}</span>
                </div>
              )}
              {settings.licenseNo && (
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] pt-1 font-mono">
                  {tr('License', 'परवाना क्र.')}: {settings.licenseNo}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {gallery.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
              >
                <div className="aspect-[4/3] bg-[#F3F4F1] dark:bg-[#18221C]">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    fallbackLabel={item.title}
                  />
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#525E55] dark:text-[#A5B5AA]">{item.category}</p>
                  <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] line-clamp-1 mt-0.5">
                    {item.title}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
