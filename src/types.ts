export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface Product {
  id: number;
  categoryId: number;
  name: string;
  brand: string;
  description: string;
  price: number;
  unit: string;
  stockStatus: StockStatus;
  stockQty: number;
  details: string;
  safetyInfo: string;
  isFeatured: boolean;
  isNew: boolean;
  imageUrl: string;
  createdAt?: string;
}

export type AlertType =
  | 'pest_outbreak'
  | 'crop_disease'
  | 'pesticide_safety'
  | 'weather_warning'
  | 'seasonal_advisory'
  | 'fertilizer_advisory';

export interface CropAlert {
  id: number;
  title: string;
  alertType: AlertType;
  crop: string;
  villages: string;
  symptoms: string;
  advisory: string;
  recommendedManagement: string;
  safetyPrecautions: string;
  status: 'active' | 'expired';
  alertDate: string;
  expiryDate: string;
  imageUrl: string;
  createdAt?: string;
}

export interface StaffPermissions {
  canAddProducts: boolean;
  canEditProducts: boolean;
  canDeleteProducts: boolean;
  canChangeStock: boolean;
  canRegisterFarmers: boolean;
  canManageFarmers: boolean;
  canManageAlerts: boolean;
  canManageChat: boolean;
  canUploadPhotos: boolean;
}

export interface StaffMember {
  id: number;
  email?: string;
  loginId?: string | null;
  hasPassword?: boolean;
  fullName: string;
  role: 'owner' | 'staff';
  specialty: string;
  availability: 'available' | 'busy' | 'offline';
  phone: string;
  bio: string;
  photoUrl: string;
  isActive: boolean;
  permissions?: StaffPermissions;
}

export interface FarmerCrop {
  id?: number;
  cropName: string;
  season: string;
  acreage: string;
}

export interface Farmer {
  id: number;
  loginId?: string | null;
  fullName: string;
  mobile: string;
  village: string;
  taluka: string;
  district: string;
  landArea: string;
  photoUrl: string;
  notes: string;
  registrationDate: string;
  crops: FarmerCrop[];
}

export interface FarmerAuthProfile {
  id: number;
  loginId: string;
  fullName: string;
  mobile: string;
  village: string;
  taluka: string;
  district: string;
  landArea: string;
}

export interface DealerLocation {
  id: string;
  name: string;
  nameMr: string;
  type: 'Main Store' | 'Sub-Center' | 'Authorized Partner';
  typeMr: string;
  address: string;
  addressMr: string;
  taluka: string;
  district: string;
  phone: string;
  hours: string;
  lat: number;
  lng: number;
  distanceKm: number;
  /** true only when the exact shop pin was configured (SHOP_LAT / SHOP_LNG). */
  exact?: boolean;
  services: string[];
  servicesMr: string[];
  stockFocus: string;
  stockFocusMr: string;
}

export interface Conversation {
  id: number;
  farmerId?: number | null;
  farmerLoginId?: string;
  guestName: string;
  guestMobile: string;
  guestVillage: string;
  assignedStaffId: number | null;
  productId: number | null;
  status: 'open' | 'resolved';
  recoveryCode?: string;
  unreadForStaff?: number;
  unreadForGuest?: number;
  lastMessageAt: string;
  createdAt?: string;
}

export interface MessageAttachment {
  id: number;
  messageId: number;
  imageUrl: string;
  fileName: string;
  mimeType: string;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderType: 'guest' | 'staff';
  senderName: string;
  senderProfileId: number | null;
  body: string;
  productId: number | null;
  isSeen: boolean;
  seenAt?: string | null;
  createdAt: string;
  attachments: MessageAttachment[];
}

export interface AppNotification {
  id: number;
  audience: string;
  title: string;
  message: string;
  type: 'alert' | 'chat' | 'stock' | 'system';
  linkTarget: string;
  isRead: boolean;
  createdAt: string;
}

export interface ShopGalleryItem {
  id: number;
  title: string;
  category: string;
  imageUrl: string;
  caption: string;
  createdAt?: string;
}

export interface OverviewMetrics {
  totalProducts: number;
  availableProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  totalFarmers: number;
  todaysChats: number;
  unansweredChats: number;
  activeAlerts: number;
  totalStaff: number;
}

export interface AuditLog {
  id: number;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface BootstrapData {
  categories: Category[];
  products: Product[];
  alerts: CropAlert[];
  team: StaffMember[];
  gallery: ShopGalleryItem[];
  notifications: AppNotification[];
  settings: Record<string, string>;
}

export type AppView = 'home' | 'catalog' | 'alerts' | 'chat' | 'portal';

export type SprayStatus = 'favorable' | 'caution' | 'avoid';
export type FertilizerStatus = 'favorable' | 'caution' | 'delay';

export interface WeatherCurrent {
  observedAt: string;
  timeZoneId: string;
  isDaytime: boolean;
  conditionText: string;
  conditionType: string;
  iconUrl: string;
  tempC: number;
  feelsLikeC: number;
  humidityPct: number;
  uvIndex: number;
  rainProbPct: number;
  rainQpfMm: number;
  thunderstormProbPct: number;
  windSpeedKmh: number;
  windGustKmh: number;
  windCardinal: string;
  cloudCoverPct: number;
}

export interface WeatherHourlyPoint {
  startTime: string;
  hourLabel: string;
  isDaytime: boolean;
  conditionText: string;
  iconUrl: string;
  tempC: number;
  humidityPct: number;
  rainProbPct: number;
  rainQpfMm: number;
  windSpeedKmh: number;
  windGustKmh: number;
  sprayStatus: SprayStatus;
  sprayReason: string;
}

export interface WeatherDailyPoint {
  dateLabel: string;
  dayName: string;
  conditionText: string;
  iconUrl: string;
  maxTempC: number;
  minTempC: number;
  humidityPct: number;
  rainProbPct: number;
  rainQpfMm: number;
  windSpeedKmh: number;
  windGustKmh: number;
  sprayStatus: SprayStatus;
}

export interface AgronomyGuidance {
  pesticide: {
    status: SprayStatus;
    headline: string;
    detail: string;
    bestWindow: string;
  };
  fertilizer: {
    status: FertilizerStatus;
    headline: string;
    detail: string;
    dripTip: string;
  };
}

export interface WeatherForecastResponse {
  location: {
    name: string;
    formattedAddress: string;
    lat: number;
    lng: number;
    placeId?: string;
  };
  current: WeatherCurrent;
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
  guidance: AgronomyGuidance;
}

export interface PreLoginCheckResult {
  eligible: boolean;
  status: 'active' | 'suspended' | 'not_registered';
  identifier: string;
  email: string | null;
  loginId: string | null;
  hasPasswordLogin: boolean;
  hasGoogleLogin: boolean;
  fullName: string | null;
  role: 'owner' | 'staff' | null;
  specialty: string | null;
  authProvider: string;
  modules: string[];
  message: string;
}

export interface GpsPlaceInfo {
  lat: number;
  lng: number;
  shortName: string;
  village: string;
  taluka: string;
  district: string;
  state: string;
  formattedAddress: string;
}

export interface AppVersionInfo {
  latestVersion: string;
  updateNotes: string;
  publishedAt: string;
  forceUpdate: boolean;
}

export interface MarketStockTickerEvent {
  id: string;
  productId: number;
  productName: string;
  brand: string;
  unit: string;
  price: number;
  prevPrice?: number;
  stockStatus: StockStatus;
  prevStockStatus?: StockStatus;
  stockQty: number;
  prevStockQty?: number;
  eventType: 'created' | 'updated' | 'stock_updated' | 'deleted';
  timestamp: string;
}

export interface SearchGroundingSource {
  title: string;
  uri: string;
}

export interface AgriSearchResponse {
  query: string;
  location: string;
  language: 'en' | 'mr';
  answer: string;
  sources: SearchGroundingSource[];
  searchQueries: string[];
  fetchedAt: string;
}
