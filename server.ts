import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  alertImages,
  alerts,
  appSettings,
  auditLogs,
  categories,
  conversationParticipants,
  conversations,
  farmerCrops,
  farmers,
  messageAttachments,
  messages,
  notifications,
  productImages,
  products,
  profiles,
  shopGallery,
  staffPermissions,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import { SHOP } from './src/shop.ts';
import {
  type AuthRequest,
  OWNER_EMAIL,
  buildPortalProfileFromRow,
  generateRecoveryCode,
  hashGuestSecret,
  hashPortalPassword,
  requireOwner,
  requirePermission,
  requireStaffAuth,
  signFarmerSession,
  signGuestSession,
  signPortalSession,
  verifyFarmerBearer,
  verifyFirebaseBearer,
  verifyGuestSession,
  verifyPortalPassword,
} from './src/middleware/auth.ts';
import { CLIENT_APP_VERSION } from './src/version.ts';
import { runGroundedAgriSearch } from './src/services/geminiSearch.ts';
import { buildAppSourceZip } from './src/services/appZip.ts';

const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const app = express();
app.use(express.json({ limit: '10mb' }));

// WebSocket hub for real-time chat & notifications
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const pathname = (request.url || '').split('?')[0];
  if (pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

interface SocketClientMeta {
  ws: WebSocket;
  role: 'guest' | 'staff' | 'anonymous';
  conversationIds: Set<number>;
  profileId?: number;
  farmerId?: number;
}

const socketClients = new Set<SocketClientMeta>();

function broadcastEvent(
  eventType: string,
  payload: Record<string, unknown>,
  target?: { conversationId?: number; staffOnly?: boolean }
) {
  const frame = JSON.stringify({ type: eventType, payload, ts: Date.now() });
  for (const client of socketClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (target?.staffOnly && client.role !== 'staff') continue;
    if (target?.conversationId) {
      const hasConv = client.conversationIds.has(target.conversationId);
      if (client.role !== 'staff' && !hasConv) continue;
    }
    client.ws.send(frame);
  }
}

wss.on('connection', (ws) => {
  const meta: SocketClientMeta = {
    ws,
    role: 'anonymous',
    conversationIds: new Set<number>(),
  };
  socketClients.add(meta);

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'auth_staff' && typeof msg.token === 'string') {
        const profile = await verifyFirebaseBearer(msg.token);
        if (profile && (profile.role === 'owner' || profile.permissions.canManageChat)) {
          meta.role = 'staff';
          meta.profileId = profile.id;
          ws.send(JSON.stringify({ type: 'auth_ok', role: 'staff' }));
        }
      } else if (msg.type === 'auth_farmer' && typeof msg.token === 'string') {
        const farmer = await verifyFarmerBearer(msg.token);
        if (farmer) {
          const convRows = await db
            .select({ id: conversations.id })
            .from(conversations)
            .where(
              or(
                eq(conversations.farmerId, farmer.id),
                eq(conversations.farmerLoginId, farmer.loginId)
              )
            );
          const cids = convRows.map((r) => r.id);
          meta.role = 'guest';
          meta.farmerId = farmer.id;
          meta.conversationIds = new Set(cids);
          ws.send(JSON.stringify({ type: 'auth_ok', role: 'guest', conversationIds: cids }));
        }
      } else if (msg.type === 'auth_guest' && typeof msg.token === 'string') {
        const cids = verifyGuestSession(msg.token);
        if (cids) {
          meta.role = 'guest';
          meta.conversationIds = new Set(cids);
          ws.send(JSON.stringify({ type: 'auth_ok', role: 'guest', conversationIds: cids }));
        }
      }
    } catch {
      // Ignore malformed WS payloads
    }
  });

  ws.on('close', () => {
    socketClients.delete(meta);
  });
});

// Lazy seed helper invoked on API routes
async function withSeed() {
  await ensureSeeded();
}

async function logAudit(
  actorProfileId: number | null,
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string
) {
  try {
    await db.insert(auditLogs).values({
      actorProfileId,
      actorEmail,
      action,
      entityType,
      entityId,
      summary,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

// ==========================================
// 1. PUBLIC STOREFRONT, CATALOG, ALERTS & TEAM
// ==========================================

app.get('/api/bootstrap', async (_req, res) => {
  try {
    await withSeed();
    const [cats, prods, activeAlerts, team, gallery, notifs, settingsRows] =
      await Promise.all([
        db.select().from(categories).orderBy(asc(categories.sortOrder)),
        db.select().from(products).orderBy(desc(products.isFeatured), desc(products.id)),
        db.select().from(alerts).orderBy(desc(alerts.id)),
        db
          .select({
            id: profiles.id,
            fullName: profiles.fullName,
            role: profiles.role,
            specialty: profiles.specialty,
            availability: profiles.availability,
            phone: profiles.phone,
            bio: profiles.bio,
            photoUrl: profiles.photoUrl,
            isActive: profiles.isActive,
          })
          .from(profiles)
          .where(eq(profiles.isActive, true))
          .orderBy(asc(profiles.id)),
        db.select().from(shopGallery).orderBy(desc(shopGallery.id)),
        db
          .select()
          .from(notifications)
          .where(eq(notifications.audience, 'all'))
          .orderBy(desc(notifications.id))
          .limit(20),
        db.select().from(appSettings),
      ]);

    const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
    res.json({
      categories: cats,
      products: prods,
      alerts: activeAlerts,
      team,
      gallery,
      notifications: notifs,
      settings,
    });
  } catch (err) {
    console.error('Bootstrap failed:', err);
    res.status(500).json({ error: 'Unable to load storefront data.' });
  }
});

// Live App Version & Update Release Metadata (never cached)
app.get('/api/app-version', async (_req, res) => {
  try {
    await withSeed();
    const rows = await db
      .select()
      .from(appSettings)
      .where(
        inArray(appSettings.key, [
          'latestAppVersion',
          'updateNotes',
          'updatePublishedAt',
          'forceUpdate',
        ])
      );
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      latestVersion: map.latestAppVersion || CLIENT_APP_VERSION,
      updateNotes:
        map.updateNotes ||
        'Latest crop advisories, weather charts, growth tracker & offline catalog improvements.',
      publishedAt: map.updatePublishedAt || new Date().toISOString(),
      forceUpdate: map.forceUpdate === 'true',
    });
  } catch (err) {
    console.error('Version check failed:', err);
    res.status(500).json({ error: 'Unable to check latest app version.' });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    await withSeed();
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const stockStatus =
      typeof req.query.stockStatus === 'string' ? req.query.stockStatus.trim() : '';

    const conditions = [];
    if (q) {
      conditions.push(
        or(
          ilike(products.name, `%${q}%`),
          ilike(products.brand, `%${q}%`),
          ilike(products.description, `%${q}%`)
        )
      );
    }
    if (categoryId && Number.isInteger(categoryId)) {
      conditions.push(eq(products.categoryId, categoryId));
    }
    if (stockStatus && ['in_stock', 'low_stock', 'out_of_stock'].includes(stockStatus)) {
      conditions.push(eq(products.stockStatus, stockStatus));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(products)
            .where(and(...conditions))
            .orderBy(desc(products.isFeatured), desc(products.id))
        : await db.select().from(products).orderBy(desc(products.isFeatured), desc(products.id));

    res.json(rows);
  } catch (err) {
    console.error('Products query failed:', err);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    await withSeed();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    const found = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (found.length === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    const product = found[0];
    const [images, related] = await Promise.all([
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, id))
        .orderBy(asc(productImages.sortOrder)),
      db
        .select()
        .from(products)
        .where(and(eq(products.categoryId, product.categoryId), sql`${products.id} <> ${id}`))
        .limit(4),
    ]);
    res.json({ product, images, related });
  } catch (err) {
    console.error('Product detail failed:', err);
    res.status(500).json({ error: 'Failed to fetch product details.' });
  }
});

app.get('/api/alerts', async (_req, res) => {
  try {
    await withSeed();
    const rows = await db.select().from(alerts).orderBy(desc(alerts.id));
    const imgs = await db.select().from(alertImages);
    const imgsByAlert = new Map<number, typeof imgs>();
    for (const img of imgs) {
      const list = imgsByAlert.get(img.alertId) || [];
      list.push(img);
      imgsByAlert.set(img.alertId, list);
    }
    res.json(
      rows.map((a) => ({
        ...a,
        extraImages: imgsByAlert.get(a.id) || [],
      }))
    );
  } catch (err) {
    console.error('Alerts fetch failed:', err);
    res.status(500).json({ error: 'Failed to load alerts.' });
  }
});

app.post('/api/notifications/:id/read', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid notification ID.' });
    }
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark notification read failed:', err);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

// ==========================================
// 1B. LOCAL FIELD WEATHER & AGRONOMY GUIDANCE
// ==========================================

const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
// Approximate centre only (see src/shop.ts). Set SHOP_LAT / SHOP_LNG in .env for the exact shop pin.
const DEFAULT_SHOP_LOCATION: { lat: number; lng: number; name: string; formattedAddress: string } = {
  lat: Number.isFinite(Number(process.env.SHOP_LAT)) && process.env.SHOP_LAT ? Number(process.env.SHOP_LAT) : SHOP.approxLat,
  lng: Number.isFinite(Number(process.env.SHOP_LNG)) && process.env.SHOP_LNG ? Number(process.env.SHOP_LNG) : SHOP.approxLng,
  name: SHOP.areaEn,
  formattedAddress: `${SHOP.addressEn}, Satara, Maharashtra, India`,
};

class GmpQuotaError extends Error {
  constructor(message = 'Google Maps Platform quota reached.') {
    super(message);
    this.name = 'GmpQuotaError';
  }
}

function isQuotaPayload(status: number, body: Record<string, unknown> | null): boolean {
  if (status === 429) return true;
  const errObj = body?.error as Record<string, unknown> | undefined;
  return errObj?.status === 'RESOURCE_EXHAUSTED';
}

function formatWindCardinal(cardinal?: string): string {
  if (!cardinal || typeof cardinal !== 'string') return 'Calm';
  return cardinal
    .split('_')
    .map((part) => {
      switch (part) {
        case 'NORTH':
          return 'N';
        case 'SOUTH':
          return 'S';
        case 'EAST':
          return 'E';
        case 'WEST':
          return 'W';
        default:
          return part.slice(0, 1);
      }
    })
    .join('');
}

function formatHourLabel(displayDateTime?: { hours?: number }): string {
  const h = Number(displayDateTime?.hours ?? 0);
  const period = h >= 12 ? 'PM' : 'AM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12} ${period}`;
}

function formatDayMeta(displayDate?: { year?: number; month?: number; day?: number }): {
  dayName: string;
  dateLabel: string;
} {
  if (!displayDate?.year || !displayDate?.month || !displayDate?.day) {
    return { dayName: 'Day', dateLabel: '' };
  }
  const dt = new Date(Date.UTC(displayDate.year, displayDate.month - 1, displayDate.day));
  const dayName = dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  const dateLabel = dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return { dayName, dateLabel };
}

function evaluateSprayConditions(params: {
  tempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windGustKmh: number;
  rainProbPct: number;
  rainQpfMm: number;
  thunderstormProbPct: number;
  uvIndex: number;
}): {
  status: 'favorable' | 'caution' | 'avoid';
  headline: string;
  reason: string;
} {
  const {
    tempC,
    humidityPct,
    windSpeedKmh,
    windGustKmh,
    rainProbPct,
    rainQpfMm,
    thunderstormProbPct,
    uvIndex,
  } = params;

  if (thunderstormProbPct >= 40 || rainProbPct >= 50 || rainQpfMm >= 1.0) {
    return {
      status: 'avoid',
      headline: 'Avoid Spraying (Wash-Off Risk)',
      reason: `Rain probability (${rainProbPct}%) risks washing foliar pesticide off leaves before absorption.`,
    };
  }
  if (windSpeedKmh > 18 || windGustKmh > 26) {
    return {
      status: 'avoid',
      headline: 'Avoid Spraying (High Drift Risk)',
      reason: `Wind at ${Math.round(windSpeedKmh)} km/h (gusts ${Math.round(windGustKmh)} km/h) causes heavy chemical drift and uneven coverage.`,
    };
  }
  if (tempC >= 36) {
    return {
      status: 'avoid',
      headline: 'Avoid Spraying (Heat Stress)',
      reason: `High temperature (${Math.round(tempC)}°C) causes rapid droplet evaporation and risks crop leaf scorch.`,
    };
  }

  if (rainProbPct >= 25 || rainQpfMm > 0.2) {
    return {
      status: 'caution',
      headline: 'Spray With Sticker (Rain Watch)',
      reason: `Moderate shower chance (${rainProbPct}%). Use a silicon spreader-sticker and ensure at least 3 dry hours.`,
    };
  }
  if (windSpeedKmh > 11 || windGustKmh > 18) {
    return {
      status: 'caution',
      headline: 'Moderate Wind — Keep Boom Low',
      reason: `Breeze at ${Math.round(windSpeedKmh)} km/h. Spray close to the crop canopy with coarse droplets.`,
    };
  }
  if (tempC >= 31 || uvIndex >= 8 || humidityPct < 35) {
    return {
      status: 'caution',
      headline: 'Wait for Cooler Hours',
      reason: `Warm/dry air (${Math.round(tempC)}°C, ${humidityPct}% RH). Schedule spraying for early morning or late evening.`,
    };
  }

  return {
    status: 'favorable',
    headline: 'Favorable for Pesticide Spraying',
    reason: `Calm winds (${Math.round(windSpeedKmh)} km/h), low rain risk (${rainProbPct}%), and ${Math.round(tempC)}°C support clean droplet retention.`,
  };
}

function evaluateFertilizerConditions(params: {
  tempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  rainProbPct: number;
  rainQpfMm: number;
  next6hRainProbMax: number;
  next6hQpfTotal: number;
}): {
  status: 'favorable' | 'caution' | 'delay';
  headline: string;
  detail: string;
  dripTip: string;
} {
  const {
    tempC,
    humidityPct,
    rainProbPct,
    rainQpfMm,
    next6hRainProbMax,
    next6hQpfTotal,
  } = params;

  if (rainQpfMm >= 8 || next6hQpfTotal >= 10 || rainProbPct >= 65 || next6hRainProbMax >= 70) {
    return {
      status: 'delay',
      headline: 'Delay Soil Broadcasting (Leaching Risk)',
      detail: `Expected rainfall (${Math.max(rainProbPct, next6hRainProbMax)}% chance, ~${next6hQpfTotal.toFixed(1)} mm in 6h) can wash away Urea, DAP, or Potash before roots absorb it.`,
      dripTip: 'Wait for standing water to drain; resume basal or drip fertigation once heavy rain passes.',
    };
  }

  if (tempC >= 34 && humidityPct < 40) {
    return {
      status: 'caution',
      headline: 'Apply With Immediate Light Irrigation',
      detail: `Hot, dry surface air (${Math.round(tempC)}°C, ${humidityPct}% RH) increases nitrogen volatilization loss if Urea sits uncovered.`,
      dripTip: 'Top-dress late afternoon and follow with light irrigation or run water-soluble 19:19:19 via drip.',
    };
  }

  if (rainProbPct >= 35 || next6hRainProbMax >= 40) {
    return {
      status: 'caution',
      headline: 'Split Dose Recommended',
      detail: `Passing showers possible (${Math.max(rainProbPct, next6hRainProbMax)}% chance). Incorporate granular fertilizer into soil rather than surface broadcasting.`,
      dripTip: 'Prefer split drip fertigation or neem-coated Urea in small doses to minimize nutrient runoff.',
    };
  }

  return {
    status: 'favorable',
    headline: 'Good Conditions for Fertilizer Application',
    detail: `Steady weather (${Math.round(tempC)}°C, low runoff risk) suits basal application, top-dressing, and micronutrient sprays.`,
    dripTip: 'Ensure adequate root-zone moisture before applying granular NPK or running drip fertigation.',
  };
}

app.get('/api/weather', async (req, res) => {
  try {
    const mapsApiKey = (
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    if (!mapsApiKey) {
      return res.status(503).json({
        error: 'Weather service API key is not configured yet.',
      });
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const rawLat = req.query.lat !== undefined ? Number(req.query.lat) : null;
    const rawLng = req.query.lng !== undefined ? Number(req.query.lng) : null;

    let lat = DEFAULT_SHOP_LOCATION.lat;
    let lng = DEFAULT_SHOP_LOCATION.lng;
    let locationName = DEFAULT_SHOP_LOCATION.name;
    let formattedAddress = DEFAULT_SHOP_LOCATION.formattedAddress;
    let placeId: string | undefined;

    if (q) {
      // Forward Geocoding API v4
      const geoUrl = new URL(
        `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(q)}`
      );
      geoUrl.searchParams.set('regionCode', 'IN');
      geoUrl.searchParams.set('languageCode', 'en');

      const geoRes = await fetch(geoUrl.toString(), {
        headers: {
          'X-Goog-Api-Key': mapsApiKey,
          'X-Goog-FieldMask':
            'results.placeId,results.location,results.formattedAddress,results.addressComponents',
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        },
      });
      const geoJson = (await geoRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (isQuotaPayload(geoRes.status, geoJson)) {
        throw new GmpQuotaError();
      }
      if (!geoRes.ok) {
        return res.status(502).json({ error: 'Unable to look up that village or town.' });
      }
      const results = (geoJson?.results as Array<Record<string, unknown>> | undefined) || [];
      if (results.length === 0) {
        return res.status(404).json({
          error: `No location matched "${q}". Try adding district or state (e.g., "Phaltan, Satara").`,
        });
      }
      const first = results[0];
      const loc = first.location as { latitude?: number; longitude?: number } | undefined;
      if (typeof loc?.latitude !== 'number' || typeof loc?.longitude !== 'number') {
        return res.status(404).json({ error: 'Coordinates unavailable for that location.' });
      }
      lat = loc.latitude;
      lng = loc.longitude;
      placeId = typeof first.placeId === 'string' ? first.placeId : undefined;
      formattedAddress =
        typeof first.formattedAddress === 'string' ? first.formattedAddress : q;
      const comps = (first.addressComponents as Array<Record<string, unknown>> | undefined) || [];
      const locality = comps.find((c) =>
        Array.isArray(c.types) && (c.types.includes('locality') || c.types.includes('sublocality'))
      );
      const district = comps.find((c) =>
        Array.isArray(c.types) && c.types.includes('administrative_area_level_3')
      );
      const shortParts = [locality?.longText, district?.longText].filter(
        (v): v is string => typeof v === 'string' && v.length > 0
      );
      locationName =
        shortParts.length > 0
          ? shortParts.join(', ')
          : formattedAddress.split(',').slice(0, 2).join(',').trim();
    } else if (
      rawLat !== null &&
      rawLng !== null &&
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      rawLat >= -90 &&
      rawLat <= 90 &&
      rawLng >= -180 &&
      rawLng <= 180
    ) {
      lat = rawLat;
      lng = rawLng;
      locationName = `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
      formattedAddress = `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

      // Reverse Geocoding API v4 to resolve human-readable village/town label
      const revUrl = new URL('https://geocode.googleapis.com/v4/geocode/location');
      revUrl.searchParams.set('location.latitude', String(lat));
      revUrl.searchParams.set('location.longitude', String(lng));
      revUrl.searchParams.set('languageCode', 'en');

      const revRes = await fetch(revUrl.toString(), {
        headers: {
          'X-Goog-Api-Key': mapsApiKey,
          'X-Goog-FieldMask':
            'results.placeId,results.formattedAddress,results.addressComponents',
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
        },
      });
      const revJson = (await revRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (isQuotaPayload(revRes.status, revJson)) {
        throw new GmpQuotaError();
      }
      if (revRes.ok) {
        const revResults = (revJson?.results as Array<Record<string, unknown>> | undefined) || [];
        if (revResults.length > 0) {
          const top = revResults[0];
          placeId = typeof top.placeId === 'string' ? top.placeId : undefined;
          if (typeof top.formattedAddress === 'string') {
            formattedAddress = top.formattedAddress;
          }
          const comps =
            (top.addressComponents as Array<Record<string, unknown>> | undefined) || [];
          const locality = comps.find(
            (c) =>
              Array.isArray(c.types) &&
              (c.types.includes('locality') || c.types.includes('administrative_area_level_3'))
          );
          const state = comps.find(
            (c) =>
              Array.isArray(c.types) && c.types.includes('administrative_area_level_1')
          );
          const shortParts = [locality?.longText, state?.shortText].filter(
            (v): v is string => typeof v === 'string' && v.length > 0
          );
          if (shortParts.length > 0) {
            locationName = shortParts.join(', ');
          } else if (formattedAddress) {
            locationName = formattedAddress.split(',').slice(0, 2).join(',').trim();
          }
        }
      }
    }

    const weatherHeaders = {
      'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
    };

    const currentUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
    currentUrl.searchParams.set('key', mapsApiKey);
    currentUrl.searchParams.set('location.latitude', String(lat));
    currentUrl.searchParams.set('location.longitude', String(lng));
    currentUrl.searchParams.set('unitsSystem', 'METRIC');

    const hourlyUrl = new URL('https://weather.googleapis.com/v1/forecast/hours:lookup');
    hourlyUrl.searchParams.set('key', mapsApiKey);
    hourlyUrl.searchParams.set('location.latitude', String(lat));
    hourlyUrl.searchParams.set('location.longitude', String(lng));
    hourlyUrl.searchParams.set('hours', '12');
    hourlyUrl.searchParams.set('pageSize', '12');
    hourlyUrl.searchParams.set('unitsSystem', 'METRIC');

    const dailyUrl = new URL('https://weather.googleapis.com/v1/forecast/days:lookup');
    dailyUrl.searchParams.set('key', mapsApiKey);
    dailyUrl.searchParams.set('location.latitude', String(lat));
    dailyUrl.searchParams.set('location.longitude', String(lng));
    dailyUrl.searchParams.set('days', '7');
    dailyUrl.searchParams.set('pageSize', '7');
    dailyUrl.searchParams.set('unitsSystem', 'METRIC');

    const [currRes, hourRes, dayRes] = await Promise.all([
      fetch(currentUrl.toString(), { headers: weatherHeaders }),
      fetch(hourlyUrl.toString(), { headers: weatherHeaders }),
      fetch(dailyUrl.toString(), { headers: weatherHeaders }),
    ]);

    const [currJson, hourJson, dayJson] = await Promise.all([
      currRes.json().catch(() => null),
      hourRes.json().catch(() => null),
      dayRes.json().catch(() => null),
    ]);

    if (
      isQuotaPayload(currRes.status, currJson) ||
      isQuotaPayload(hourRes.status, hourJson) ||
      isQuotaPayload(dayRes.status, dayJson)
    ) {
      throw new GmpQuotaError();
    }

    if (!currRes.ok) {
      return res.status(502).json({
        error: 'Weather forecast temporarily unavailable for this location.',
      });
    }

    const currentTemp = Number(currJson?.temperature?.degrees ?? 0);
    const currentHumidity = Number(currJson?.relativeHumidity ?? 0);
    const currentWindSpeed = Number(currJson?.wind?.speed?.value ?? 0);
    const currentWindGust = Number(currJson?.wind?.gust?.value ?? currentWindSpeed);
    const currentRainProb = Number(currJson?.precipitation?.probability?.percent ?? 0);
    const currentRainQpf = Number(currJson?.precipitation?.qpf?.quantity ?? 0);
    const currentThunderProb = Number(currJson?.thunderstormProbability ?? 0);
    const currentUv = Number(currJson?.uvIndex ?? 0);

    const rawHours = Array.isArray(hourJson?.forecastHours) ? hourJson.forecastHours : [];
    const hourly = rawHours.map((h: Record<string, unknown>) => {
      const hTemp = Number((h.temperature as Record<string, unknown> | undefined)?.degrees ?? 0);
      const hHumidity = Number(h.relativeHumidity ?? 0);
      const hPrecip = h.precipitation as Record<string, Record<string, unknown>> | undefined;
      const hRainProb = Number(hPrecip?.probability?.percent ?? 0);
      const hRainQpf = Number(hPrecip?.qpf?.quantity ?? 0);
      const hWind = h.wind as Record<string, Record<string, unknown>> | undefined;
      const hWindSpeed = Number(hWind?.speed?.value ?? 0);
      const hWindGust = Number(hWind?.gust?.value ?? hWindSpeed);
      const hThunder = Number(h.thunderstormProbability ?? 0);
      const hUv = Number(h.uvIndex ?? 0);
      const cond = h.weatherCondition as Record<string, unknown> | undefined;
      const desc = cond?.description as Record<string, unknown> | undefined;
      const iconBase = typeof cond?.iconBaseUri === 'string' ? cond.iconBaseUri : '';

      const sprayEval = evaluateSprayConditions({
        tempC: hTemp,
        humidityPct: hHumidity,
        windSpeedKmh: hWindSpeed,
        windGustKmh: hWindGust,
        rainProbPct: hRainProb,
        rainQpfMm: hRainQpf,
        thunderstormProbPct: hThunder,
        uvIndex: hUv,
      });

      return {
        startTime: String(
          (h.interval as Record<string, unknown> | undefined)?.startTime ?? ''
        ),
        hourLabel: formatHourLabel(
          h.displayDateTime as { hours?: number } | undefined
        ),
        isDaytime: Boolean(h.isDaytime),
        conditionText: String(desc?.text ?? 'Clear'),
        iconUrl: iconBase ? `${iconBase}.svg` : '',
        tempC: Math.round(hTemp * 10) / 10,
        humidityPct: hHumidity,
        rainProbPct: hRainProb,
        rainQpfMm: Math.round(hRainQpf * 10) / 10,
        windSpeedKmh: Math.round(hWindSpeed),
        windGustKmh: Math.round(hWindGust),
        sprayStatus: sprayEval.status,
        sprayReason: sprayEval.headline,
      };
    });

    let rawDays = Array.isArray(dayJson?.forecastDays) ? [...dayJson.forecastDays] : [];
    if (rawDays.length < 7 && typeof dayJson?.nextPageToken === 'string' && dayJson.nextPageToken) {
      const page2Url = new URL(dailyUrl.toString());
      page2Url.searchParams.set('pageToken', dayJson.nextPageToken);
      const page2Res = await fetch(page2Url.toString(), { headers: weatherHeaders });
      const page2Json = await page2Res.json().catch(() => null);
      if (isQuotaPayload(page2Res.status, page2Json)) {
        throw new GmpQuotaError();
      }
      if (page2Res.ok && Array.isArray(page2Json?.forecastDays)) {
        rawDays = [...rawDays, ...page2Json.forecastDays].slice(0, 7);
      }
    }
    const daily = rawDays.map((d: Record<string, unknown>) => {
      const daytime = (d.daytimeForecast as Record<string, unknown> | undefined) || {};
      const cond = daytime.weatherCondition as Record<string, unknown> | undefined;
      const desc = cond?.description as Record<string, unknown> | undefined;
      const iconBase = typeof cond?.iconBaseUri === 'string' ? cond.iconBaseUri : '';
      const dPrecip = daytime.precipitation as Record<string, Record<string, unknown>> | undefined;
      const dRainProb = Number(dPrecip?.probability?.percent ?? 0);
      const dRainQpf = Number(dPrecip?.qpf?.quantity ?? 0);
      const dWind = daytime.wind as Record<string, Record<string, unknown>> | undefined;
      const dWindSpeed = Number(dWind?.speed?.value ?? 0);
      const dWindGust = Number(dWind?.gust?.value ?? dWindSpeed);
      const maxTempC = Number(
        (d.maxTemperature as Record<string, unknown> | undefined)?.degrees ?? 0
      );
      const minTempC = Number(
        (d.minTemperature as Record<string, unknown> | undefined)?.degrees ?? 0
      );
      const dHumidity = Number(daytime.relativeHumidity ?? 0);
      const dThunder = Number(daytime.thunderstormProbability ?? 0);
      const dUv = Number(daytime.uvIndex ?? 0);
      const { dayName, dateLabel } = formatDayMeta(
        d.displayDate as { year?: number; month?: number; day?: number } | undefined
      );

      const sprayEval = evaluateSprayConditions({
        tempC: maxTempC,
        humidityPct: dHumidity,
        windSpeedKmh: dWindSpeed,
        windGustKmh: dWindGust,
        rainProbPct: dRainProb,
        rainQpfMm: dRainQpf,
        thunderstormProbPct: dThunder,
        uvIndex: dUv,
      });

      return {
        dayName,
        dateLabel,
        conditionText: String(desc?.text ?? 'Clear'),
        iconUrl: iconBase ? `${iconBase}.svg` : '',
        maxTempC: Math.round(maxTempC),
        minTempC: Math.round(minTempC),
        humidityPct: dHumidity,
        rainProbPct: dRainProb,
        rainQpfMm: Math.round(dRainQpf * 10) / 10,
        windSpeedKmh: Math.round(dWindSpeed),
        windGustKmh: Math.round(dWindGust),
        sprayStatus: sprayEval.status,
      };
    });

    const currentSpray = evaluateSprayConditions({
      tempC: currentTemp,
      humidityPct: currentHumidity,
      windSpeedKmh: currentWindSpeed,
      windGustKmh: currentWindGust,
      rainProbPct: currentRainProb,
      rainQpfMm: currentRainQpf,
      thunderstormProbPct: currentThunderProb,
      uvIndex: currentUv,
    });

    // Determine best upcoming favorable spray window in the next 12 hours
    let bestWindow = 'Monitor hourly conditions before mixing spray tank.';
    const firstFavIdx = hourly.findIndex((h: { sprayStatus: string }) => h.sprayStatus === 'favorable');
    if (firstFavIdx >= 0) {
      let endIdx = firstFavIdx;
      while (endIdx + 1 < hourly.length && hourly[endIdx + 1].sprayStatus === 'favorable') {
        endIdx += 1;
      }
      bestWindow =
        firstFavIdx === 0
          ? endIdx > 0
            ? `Good spray window now through ${hourly[endIdx].hourLabel}.`
            : `Good spray window during ${hourly[0].hourLabel}.`
          : endIdx > firstFavIdx
          ? `Best upcoming window: ${hourly[firstFavIdx].hourLabel} – ${hourly[endIdx].hourLabel}.`
          : `Best upcoming window: around ${hourly[firstFavIdx].hourLabel}.`;
    } else {
      const firstCaution = hourly.find((h: { sprayStatus: string }) => h.sprayStatus === 'caution');
      if (firstCaution) {
        bestWindow = `No ideal calm hours in the next 12h; mildest window is ${firstCaution.hourLabel} (spray low with sticker).`;
      } else {
        bestWindow = 'Hold pesticide spraying for the next 12 hours due to rain or wind.';
      }
    }

    const next6h = hourly.slice(0, 6);
    const next6hRainProbMax = next6h.reduce(
      (max: number, h: { rainProbPct: number }) => Math.max(max, h.rainProbPct),
      0
    );
    const next6hQpfTotal = next6h.reduce(
      (sum: number, h: { rainQpfMm: number }) => sum + h.rainQpfMm,
      0
    );

    const fertilizerGuidance = evaluateFertilizerConditions({
      tempC: currentTemp,
      humidityPct: currentHumidity,
      windSpeedKmh: currentWindSpeed,
      rainProbPct: currentRainProb,
      rainQpfMm: currentRainQpf,
      next6hRainProbMax,
      next6hQpfTotal,
    });

    const currCond = currJson?.weatherCondition as Record<string, unknown> | undefined;
    const currDesc = currCond?.description as Record<string, unknown> | undefined;
    const currIconBase = typeof currCond?.iconBaseUri === 'string' ? currCond.iconBaseUri : '';

    res.json({
      location: {
        name: locationName,
        formattedAddress,
        lat,
        lng,
        ...(placeId ? { placeId } : {}),
      },
      current: {
        observedAt: String(currJson?.currentTime ?? new Date().toISOString()),
        timeZoneId: String(currJson?.timeZone?.id ?? 'Asia/Kolkata'),
        isDaytime: Boolean(currJson?.isDaytime),
        conditionText: String(currDesc?.text ?? 'Clear'),
        conditionType: String(currCond?.type ?? 'CLEAR'),
        iconUrl: currIconBase ? `${currIconBase}.svg` : '',
        tempC: Math.round(currentTemp * 10) / 10,
        feelsLikeC: Math.round(Number(currJson?.feelsLikeTemperature?.degrees ?? currentTemp) * 10) / 10,
        humidityPct: currentHumidity,
        uvIndex: currentUv,
        rainProbPct: currentRainProb,
        rainQpfMm: Math.round(currentRainQpf * 10) / 10,
        thunderstormProbPct: currentThunderProb,
        windSpeedKmh: Math.round(currentWindSpeed),
        windGustKmh: Math.round(currentWindGust),
        windCardinal: formatWindCardinal(currJson?.wind?.direction?.cardinal),
        cloudCoverPct: Number(currJson?.cloudCover ?? 0),
      },
      hourly,
      daily,
      guidance: {
        pesticide: {
          status: currentSpray.status,
          headline: currentSpray.headline,
          detail: currentSpray.reason,
          bestWindow,
        },
        fertilizer: fertilizerGuidance,
      },
    });
  } catch (err) {
    if (err instanceof GmpQuotaError) {
      return res.status(429).json({
        error: 'Google Maps Platform quota reached.',
        quotaExceeded: true,
      });
    }
    console.error('Weather forecast lookup failed:', err);
    res.status(500).json({ error: 'Failed to load local weather forecast.' });
  }
});

// Explicit Reverse Geocoding endpoint for GPS Access feature
app.get('/api/location/reverse', async (req, res) => {
  try {
    const rawLat = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const rawLng = req.query.lng !== undefined ? Number(req.query.lng) : NaN;

    if (
      !Number.isFinite(rawLat) ||
      !Number.isFinite(rawLng) ||
      rawLat < -90 ||
      rawLat > 90 ||
      rawLng < -180 ||
      rawLng > 180
    ) {
      return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    }

    const mapsApiKey = (
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    const fallbackLabel = `GPS (${rawLat.toFixed(2)}, ${rawLng.toFixed(2)})`;
    const fallbackAddress = `GPS (${rawLat.toFixed(4)}, ${rawLng.toFixed(4)})`;

    if (!mapsApiKey) {
      return res.json({
        lat: rawLat,
        lng: rawLng,
        shortName: fallbackLabel,
        village: '',
        taluka: '',
        district: '',
        state: '',
        formattedAddress: fallbackAddress,
      });
    }

    const revUrl = new URL('https://geocode.googleapis.com/v4/geocode/location');
    revUrl.searchParams.set('location.latitude', String(rawLat));
    revUrl.searchParams.set('location.longitude', String(rawLng));
    revUrl.searchParams.set('languageCode', 'en');

    const revRes = await fetch(revUrl.toString(), {
      headers: {
        'X-Goog-Api-Key': mapsApiKey,
        'X-Goog-FieldMask':
          'results.placeId,results.formattedAddress,results.addressComponents',
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
      },
    });

    const revJson = (await revRes.json().catch(() => null)) as Record<string, unknown> | null;
    if (isQuotaPayload(revRes.status, revJson)) {
      return res.status(429).json({
        error: 'Google Maps Platform quota reached.',
        quotaExceeded: true,
      });
    }

    let village = '';
    let taluka = '';
    let district = '';
    let state = '';
    let formattedAddress = fallbackAddress;

    if (revRes.ok) {
      const results = (revJson?.results as Array<Record<string, unknown>> | undefined) || [];
      if (results.length > 0) {
        const top = results[0];
        if (typeof top.formattedAddress === 'string' && top.formattedAddress.trim()) {
          formattedAddress = top.formattedAddress.trim();
        }
        const comps =
          (top.addressComponents as Array<Record<string, unknown>> | undefined) || [];

        const findComp = (typeNames: string[]) => {
          const match = comps.find(
            (c) =>
              Array.isArray(c.types) &&
              typeNames.some((t) => (c.types as string[]).includes(t))
          );
          return typeof match?.longText === 'string' ? match.longText.trim() : '';
        };

        village = findComp([
          'sublocality_level_1',
          'sublocality',
          'locality',
          'neighborhood',
        ]);
        taluka = findComp(['administrative_area_level_3', 'locality']);
        district = findComp(['administrative_area_level_2']);
        state = findComp(['administrative_area_level_1']);
      }
    }

    if (!village && taluka) {
      village = taluka;
    }

    const shortParts = [village || taluka, district || state].filter(
      (v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx
    );
    const shortName =
      shortParts.length > 0
        ? shortParts.join(', ')
        : formattedAddress !== fallbackAddress
        ? formattedAddress.split(',').slice(0, 2).join(',').trim()
        : fallbackLabel;

    res.json({
      lat: rawLat,
      lng: rawLng,
      shortName,
      village,
      taluka,
      district,
      state,
      formattedAddress,
    });
  } catch (err) {
    console.error('Reverse geocoding failed:', err);
    res.status(500).json({ error: 'Failed to resolve GPS location details.' });
  }
});

// ==========================================
// 1B. AUTHORIZED DISTRIBUTION DEALERS & MAPS CONFIG
// ==========================================

interface AuthorizedDealerRecord {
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
  services: string[];
  servicesMr: string[];
  stockFocus: string;
  stockFocusMr: string;
  exact?: boolean;
}

// Mahalaxmi Agro Services has one shop. No other branches or partner dealers are listed.
const AUTHORIZED_DEALERS: AuthorizedDealerRecord[] = [
  {
    id: 'mahalaxmi-main',
    name: SHOP.nameEn,
    nameMr: SHOP.nameMr,
    type: 'Main Store',
    typeMr: 'मुख्य दुकान',
    address: SHOP.addressEn,
    addressMr: SHOP.addressMr,
    taluka: '',
    district: 'Satara',
    phone: SHOP.phone,
    hours: '',
    lat: DEFAULT_SHOP_LOCATION.lat,
    lng: DEFAULT_SHOP_LOCATION.lng,
    // Only true when the owner set the real pin; otherwise coordinates are approximate.
    exact: Boolean(process.env.SHOP_LAT && process.env.SHOP_LNG),
    services: ['Fertilizers', 'Pesticides', 'Seeds', 'Farm supplies'],
    servicesMr: ['खते', 'कीटकनाशके', 'बियाणे', 'शेती साहित्य'],
    stockFocus: SHOP.taglineEn,
    stockFocusMr: SHOP.taglineMr,
  },
];

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

app.get('/api/maps-config', (_req, res) => {
  res.json({
    browserApiKey: (process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim(),
  });
});

app.get('/api/dealers', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const talukaFilter =
      typeof req.query.taluka === 'string' ? req.query.taluka.trim().toLowerCase() : '';
    const rawLat = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const rawLng = req.query.lng !== undefined ? Number(req.query.lng) : NaN;

    let refLat = DEFAULT_SHOP_LOCATION.lat;
    let refLng = DEFAULT_SHOP_LOCATION.lng;
    let refName = DEFAULT_SHOP_LOCATION.name;
    let isCustomReference = false;

    if (
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      rawLat >= -90 &&
      rawLat <= 90 &&
      rawLng >= -180 &&
      rawLng <= 180
    ) {
      refLat = rawLat;
      refLng = rawLng;
      refName = 'Your GPS Location';
      isCustomReference = true;
    } else if (q) {
      const mapsApiKey = (
        process.env.GOOGLE_MAPS_API_KEY ||
        process.env.VITE_GOOGLE_MAPS_API_KEY ||
        ''
      ).trim();

      if (mapsApiKey) {
        try {
          const geoUrl = new URL(
            `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(q)}`
          );
          geoUrl.searchParams.set('regionCode', 'IN');
          geoUrl.searchParams.set('languageCode', 'en');
          const geoRes = await fetch(geoUrl.toString(), {
            headers: {
              'X-Goog-Api-Key': mapsApiKey,
              'X-Goog-FieldMask': 'results.location,results.formattedAddress',
              'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
            },
          });
          const geoJson = (await geoRes.json().catch(() => null)) as {
            results?: Array<{
              location?: { latitude?: number; longitude?: number };
              formattedAddress?: string;
            }>;
          } | null;
          const first = geoJson?.results?.[0];
          if (
            geoRes.ok &&
            typeof first?.location?.latitude === 'number' &&
            typeof first?.location?.longitude === 'number'
          ) {
            refLat = first.location.latitude;
            refLng = first.location.longitude;
            refName = first.formattedAddress
              ? first.formattedAddress.split(',').slice(0, 2).join(',').trim()
              : q;
            isCustomReference = true;
          }
        } catch {
          // Fall back gracefully to text filtering
        }
      }
    }

    let list = AUTHORIZED_DEALERS.map((d) => ({
      ...d,
      distanceKm: haversineDistanceKm(refLat, refLng, d.lat, d.lng),
    }));

    if (talukaFilter && talukaFilter !== 'all') {
      list = list.filter((d) => d.taluka.toLowerCase() === talukaFilter);
    }

    if (q && !isCustomReference) {
      const needle = q.toLowerCase();
      const matched = list.filter(
        (d) =>
          d.name.toLowerCase().includes(needle) ||
          d.address.toLowerCase().includes(needle) ||
          d.taluka.toLowerCase().includes(needle) ||
          d.district.toLowerCase().includes(needle)
      );
      if (matched.length > 0) {
        list = matched;
      }
    }

    list.sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({
      reference: {
        name: refName,
        lat: refLat,
        lng: refLng,
        isCustom: isCustomReference,
      },
      dealers: list,
    });
  } catch (err) {
    console.error('Dealers lookup error:', err);
    res.status(500).json({ error: 'Unable to load distribution points.' });
  }
});

// ==========================================
// 2. PHOTO UPLOAD & SERVING (PATH CONFINED)
// ==========================================

app.post('/api/uploads', async (req: AuthRequest, res) => {
  try {
    await withSeed();
    const { dataUrl, fileName, purpose } = req.body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid image data URL required.' });
    }

    // Authorize staff/owner OR registered farmer OR valid guest chat session
    let authorized = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const profile = await verifyFirebaseBearer(authHeader.slice('Bearer '.length).trim());
        if (profile && (profile.role === 'owner' || profile.permissions.canUploadPhotos || profile.permissions.canManageChat)) {
          authorized = true;
        }
      } catch {
        // Fall through to check farmer / guest tokens
      }
    }
    if (!authorized && purpose === 'chat') {
      const farmerHeader = req.headers['x-farmer-token'];
      if (typeof farmerHeader === 'string' && (await verifyFarmerBearer(farmerHeader))) {
        authorized = true;
      }
      const guestHeader = req.headers['x-guest-token'];
      if (!authorized && typeof guestHeader === 'string' && verifyGuestSession(guestHeader)) {
        authorized = true;
      }
    }
    if (!authorized) {
      return res.status(403).json({ error: 'Upload authorization required.' });
    }

    const match = /^data:(image\/(jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      return res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are supported.' });
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const buffer = Buffer.from(match[3], 'base64');

    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image size must not exceed 5 MB.' });
    }

    const safeName = `${crypto.randomUUID()}.${ext}`;
    const resolvedPath = path.resolve(UPLOADS_DIR, safeName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path.' });
    }

    fs.writeFileSync(resolvedPath, buffer);
    res.json({
      url: `/api/uploads/${safeName}`,
      fileName: typeof fileName === 'string' ? path.basename(fileName).slice(0, 80) : safeName,
      mimeType,
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded photo.' });
  }
});

app.get('/api/uploads/:filename', (req, res) => {
  const safeBase = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(safeBase)) {
    return res.status(400).json({ error: 'Invalid file name.' });
  }
  const resolvedPath = path.resolve(UPLOADS_DIR, safeBase);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    return res.status(404).json({ error: 'Image not found.' });
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(resolvedPath);
});

// ==========================================
// 3. FARMER ID REGISTRATION, AUTH & REAL-TIME CHAT
// ==========================================

function serializeFarmerSummary(row: typeof farmers.$inferSelect) {
  return {
    id: row.id,
    loginId: row.loginId || '',
    fullName: row.fullName,
    mobile: row.mobile,
    village: row.village,
    taluka: row.taluka,
    district: row.district,
    landArea: row.landArea,
  };
}

async function getFarmerConversationsList(farmerId: number, loginId: string) {
  return db
    .select({
      id: conversations.id,
      farmerId: conversations.farmerId,
      farmerLoginId: conversations.farmerLoginId,
      guestName: conversations.guestName,
      guestMobile: conversations.guestMobile,
      guestVillage: conversations.guestVillage,
      assignedStaffId: conversations.assignedStaffId,
      productId: conversations.productId,
      status: conversations.status,
      recoveryCode: conversations.guestRecoveryCode,
      unreadForGuest: conversations.unreadForGuest,
      lastMessageAt: conversations.lastMessageAt,
      createdAt: conversations.createdAt,
    })
    .from(conversations)
    .where(
      or(
        eq(conversations.farmerId, farmerId),
        eq(conversations.farmerLoginId, loginId)
      )
    )
    .orderBy(desc(conversations.lastMessageAt));
}

// Farmer self-registration to obtain a Farmer ID for consultation chats
app.post('/api/chat/farmer/register', async (req, res) => {
  try {
    await withSeed();
    const {
      fullName,
      mobile,
      village,
      taluka,
      district,
      landArea,
      cropFocus,
      loginId,
      password,
    } = req.body || {};

    const cleanName = typeof fullName === 'string' ? fullName.trim().slice(0, 80) : '';
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }

    const cleanMobile = typeof mobile === 'string' ? mobile.replace(/\D/g, '').slice(-10) : '';
    if (cleanMobile.length < 10) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }

    const cleanVillage = typeof village === 'string' ? village.trim().slice(0, 80) : '';
    if (cleanVillage.length < 2) {
      return res.status(400).json({ error: 'Please enter your village or town name.' });
    }

    const cleanLoginId = normalizeLoginId(loginId);
    if (!isValidLoginId(cleanLoginId)) {
      return res.status(400).json({
        error:
          'Farmer ID must be 3–32 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
      });
    }

    const rawPassword = typeof password === 'string' ? password : '';
    if (rawPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const dup = await db
      .select({ id: farmers.id })
      .from(farmers)
      .where(sql`lower(${farmers.loginId}) = ${cleanLoginId}`)
      .limit(1);
    if (dup.length > 0) {
      return res.status(409).json({
        error: 'This Farmer ID is already taken. Choose another ID or sign in.',
      });
    }

    const passwordHash = hashPortalPassword(rawPassword);
    const [created] = await db
      .insert(farmers)
      .values({
        loginId: cleanLoginId,
        passwordHash,
        fullName: cleanName,
        mobile: cleanMobile,
        village: cleanVillage,
        taluka: typeof taluka === 'string' ? taluka.trim().slice(0, 80) : '',
        district: typeof district === 'string' ? district.trim().slice(0, 80) : '',
        landArea: typeof landArea === 'string' ? landArea.trim().slice(0, 40) : '',
        notes: 'Self-registered via Farmer Consultation Portal',
        registrationDate: new Date().toISOString().slice(0, 10),
      })
      .returning();

    if (typeof cropFocus === 'string' && cropFocus.trim()) {
      await db.insert(farmerCrops).values({
        farmerId: created.id,
        cropName: cropFocus.trim().slice(0, 60),
        season: 'Kharif',
        acreage: typeof landArea === 'string' ? landArea.trim().slice(0, 40) : '',
      });
    }

    const farmerToken = signFarmerSession(created.id, passwordHash);
    res.status(201).json({
      farmerToken,
      farmer: serializeFarmerSummary(created),
      conversations: [],
    });
  } catch (err) {
    console.error('Farmer register error:', err);
    res.status(500).json({ error: 'Unable to create Farmer ID right now.' });
  }
});

// Farmer sign-in via Farmer ID + Password
app.post('/api/chat/farmer/login', async (req, res) => {
  try {
    await withSeed();
    const cleanLoginId = normalizeLoginId(req.body?.loginId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!cleanLoginId || !password) {
      return res.status(400).json({ error: 'Farmer ID and password are required.' });
    }

    const found = await db
      .select()
      .from(farmers)
      .where(sql`lower(${farmers.loginId}) = ${cleanLoginId}`)
      .limit(1);

    const row = found[0];
    if (!row || !row.passwordHash || !verifyPortalPassword(password, row.passwordHash)) {
      return res.status(401).json({ error: 'Invalid Farmer ID or password.' });
    }

    const farmerToken = signFarmerSession(row.id, row.passwordHash);
    const convs = await getFarmerConversationsList(row.id, row.loginId || cleanLoginId);

    res.json({
      farmerToken,
      farmer: serializeFarmerSummary(row),
      conversations: convs,
    });
  } catch (err) {
    console.error('Farmer login error:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

// Get currently signed-in Farmer profile & consultation chats
app.get('/api/chat/farmer/me', async (req, res) => {
  try {
    await withSeed();
    const token = req.headers['x-farmer-token'];
    if (typeof token !== 'string') {
      return res.status(401).json({ error: 'Farmer sign-in required.' });
    }
    const farmer = await verifyFarmerBearer(token);
    if (!farmer) {
      return res.status(401).json({ error: 'Invalid or expired Farmer session.' });
    }
    const convs = await getFarmerConversationsList(farmer.id, farmer.loginId);
    res.json({ farmer, conversations: convs });
  } catch (err) {
    console.error('Farmer me error:', err);
    res.status(500).json({ error: 'Unable to load farmer profile.' });
  }
});

// Start a new farmer consultation conversation (requires registered Farmer ID)
app.post('/api/chat/conversations', async (req, res) => {
  try {
    await withSeed();
    const farmerToken = req.headers['x-farmer-token'];
    const verifiedFarmer =
      typeof farmerToken === 'string' ? await verifyFarmerBearer(farmerToken) : null;

    if (!verifiedFarmer) {
      return res.status(401).json({
        error: 'Please create or sign in with your Farmer ID before starting a consultation chat.',
      });
    }

    const {
      guestName,
      guestMobile,
      guestVillage,
      staffId,
      productId,
      initialMessage,
      imageUrl,
      existingGuestToken,
    } = req.body || {};

    const resolvedName =
      typeof guestName === 'string' && guestName.trim().length >= 2
        ? guestName.trim().slice(0, 80)
        : verifiedFarmer.fullName;
    const rawMobile =
      typeof guestMobile === 'string' && guestMobile.replace(/\D/g, '').length >= 10
        ? guestMobile.replace(/\D/g, '').slice(-10)
        : verifiedFarmer.mobile;
    const resolvedVillage =
      typeof guestVillage === 'string' && guestVillage.trim()
        ? guestVillage.trim().slice(0, 80)
        : verifiedFarmer.village;

    const secret = crypto.randomBytes(24).toString('hex');
    const recoveryCode = generateRecoveryCode();

    let assignedStaffId: number | null = null;
    if (staffId && Number.isInteger(Number(staffId))) {
      const s = await db.select().from(profiles).where(eq(profiles.id, Number(staffId))).limit(1);
      if (s.length > 0) assignedStaffId = s[0].id;
    }

    let linkedProductId: number | null = null;
    if (productId && Number.isInteger(Number(productId))) {
      const p = await db.select().from(products).where(eq(products.id, Number(productId))).limit(1);
      if (p.length > 0) linkedProductId = p[0].id;
    }

    const [conv] = await db
      .insert(conversations)
      .values({
        farmerId: verifiedFarmer.id,
        farmerLoginId: verifiedFarmer.loginId,
        guestTokenHash: hashGuestSecret(secret),
        guestRecoveryCode: recoveryCode,
        guestName: resolvedName,
        guestMobile: rawMobile,
        guestVillage: resolvedVillage,
        assignedStaffId,
        productId: linkedProductId,
        status: 'open',
        unreadForStaff: 1,
        unreadForGuest: 0,
      })
      .returning();

    await db.insert(conversationParticipants).values([
      {
        conversationId: conv.id,
        participantType: 'guest',
        participantRef: `${conv.guestName} (@${verifiedFarmer.loginId})`,
      },
      ...(assignedStaffId
        ? [
            {
              conversationId: conv.id,
              participantType: 'staff',
              participantRef: String(assignedStaffId),
            },
          ]
        : []),
    ]);

    let firstMsg = null;
    if ((typeof initialMessage === 'string' && initialMessage.trim()) || (typeof imageUrl === 'string' && imageUrl.trim())) {
      const [msgRow] = await db
        .insert(messages)
        .values({
          conversationId: conv.id,
          senderType: 'guest',
          senderName: conv.guestName,
          body: typeof initialMessage === 'string' ? initialMessage.trim() : '',
          productId: linkedProductId,
          isSeen: false,
        })
        .returning();

      if (typeof imageUrl === 'string' && imageUrl.startsWith('/api/uploads/')) {
        await db.insert(messageAttachments).values({
          messageId: msgRow.id,
          imageUrl,
          fileName: 'crop-photo.jpg',
          mimeType: 'image/jpeg',
        });
      }
      firstMsg = msgRow;
    }

    const [notif] = await db
      .insert(notifications)
      .values({
        audience: 'staff',
        title: `New Consultation from ${conv.guestName} (@${verifiedFarmer.loginId})`,
        message: typeof initialMessage === 'string' && initialMessage.trim()
          ? initialMessage.trim().slice(0, 120)
          : 'Started a new product or crop consultation chat.',
        type: 'chat',
        linkTarget: `chat:${conv.id}`,
        isRead: false,
      })
      .returning();

    const prevCids =
      typeof existingGuestToken === 'string' ? verifyGuestSession(existingGuestToken) || [] : [];
    const guestToken = signGuestSession([...prevCids, conv.id]);

    // Update any connected WS sessions for this farmer immediately
    for (const client of socketClients) {
      if (client.farmerId === verifiedFarmer.id) {
        client.conversationIds.add(conv.id);
      }
    }

    broadcastEvent('conversation:created', { conversation: conv }, { staffOnly: true });
    broadcastEvent('notification:created', { notification: notif }, { staffOnly: true });

    res.status(201).json({
      conversation: {
        id: conv.id,
        farmerId: conv.farmerId,
        farmerLoginId: conv.farmerLoginId,
        guestName: conv.guestName,
        guestMobile: conv.guestMobile,
        guestVillage: conv.guestVillage,
        assignedStaffId: conv.assignedStaffId,
        productId: conv.productId,
        status: conv.status,
        recoveryCode: conv.guestRecoveryCode,
        createdAt: conv.createdAt,
      },
      guestToken,
      recoveryCode: conv.guestRecoveryCode,
      initialMessage: firstMsg,
    });
  } catch (err) {
    console.error('Create conversation error:', err);
    res.status(500).json({ error: 'Unable to start chat conversation.' });
  }
});

// Guest conversation recovery via Recovery Code + Mobile Number
app.post('/api/chat/recover', async (req, res) => {
  try {
    await withSeed();
    const { recoveryCode, mobile, existingGuestToken } = req.body || {};
    if (typeof recoveryCode !== 'string' || typeof mobile !== 'string') {
      return res.status(400).json({ error: 'Recovery code and mobile number are required.' });
    }
    const cleanCode = recoveryCode.trim().toUpperCase();
    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (!cleanCode || cleanMobile.length < 10) {
      return res.status(400).json({ error: 'Enter a valid recovery code and 10-digit mobile number.' });
    }

    const found = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.guestRecoveryCode, cleanCode),
          eq(conversations.guestMobile, cleanMobile)
        )
      )
      .limit(1);

    if (found.length === 0) {
      return res.status(404).json({
        error: 'No chat found matching that recovery code and mobile number.',
      });
    }

    const prevCids =
      typeof existingGuestToken === 'string' ? verifyGuestSession(existingGuestToken) || [] : [];
    const guestToken = signGuestSession([...prevCids, found[0].id]);

    res.json({
      guestToken,
      conversation: {
        id: found[0].id,
        farmerId: found[0].farmerId,
        farmerLoginId: found[0].farmerLoginId,
        guestName: found[0].guestName,
        guestMobile: found[0].guestMobile,
        guestVillage: found[0].guestVillage,
        assignedStaffId: found[0].assignedStaffId,
        productId: found[0].productId,
        status: found[0].status,
        recoveryCode: found[0].guestRecoveryCode,
        lastMessageAt: found[0].lastMessageAt,
      },
    });
  } catch (err) {
    console.error('Recover chat error:', err);
    res.status(500).json({ error: 'Failed to recover conversation.' });
  }
});

// List farmer/guest's OWN conversations using x-farmer-token or x-guest-token
app.get('/api/chat/guest/conversations', async (req, res) => {
  try {
    await withSeed();
    const farmerHeader = req.headers['x-farmer-token'];
    const token = req.headers['x-guest-token'];

    const cids = new Set<number>();
    if (typeof token === 'string') {
      const parsed = verifyGuestSession(token);
      if (parsed) {
        parsed.forEach((id) => cids.add(id));
      }
    }

    let verifiedFarmerId: number | null = null;
    let verifiedFarmerLoginId: string | null = null;
    if (typeof farmerHeader === 'string') {
      const farmer = await verifyFarmerBearer(farmerHeader);
      if (farmer) {
        verifiedFarmerId = farmer.id;
        verifiedFarmerLoginId = farmer.loginId;
      }
    }

    if (cids.size === 0 && verifiedFarmerId === null) {
      return res.json([]);
    }

    const filters = [];
    if (cids.size > 0) {
      filters.push(inArray(conversations.id, Array.from(cids)));
    }
    if (verifiedFarmerId !== null) {
      filters.push(eq(conversations.farmerId, verifiedFarmerId));
    }
    if (verifiedFarmerLoginId) {
      filters.push(eq(conversations.farmerLoginId, verifiedFarmerLoginId));
    }

    const rows = await db
      .select({
        id: conversations.id,
        farmerId: conversations.farmerId,
        farmerLoginId: conversations.farmerLoginId,
        guestName: conversations.guestName,
        guestMobile: conversations.guestMobile,
        guestVillage: conversations.guestVillage,
        assignedStaffId: conversations.assignedStaffId,
        productId: conversations.productId,
        status: conversations.status,
        recoveryCode: conversations.guestRecoveryCode,
        unreadForGuest: conversations.unreadForGuest,
        lastMessageAt: conversations.lastMessageAt,
        createdAt: conversations.createdAt,
      })
      .from(conversations)
      .where(or(...filters))
      .orderBy(desc(conversations.lastMessageAt));

    res.json(rows);
  } catch (err) {
    console.error('Guest conversations list error:', err);
    res.status(500).json({ error: 'Failed to load your conversations.' });
  }
});

// Helper to verify access to a specific conversation (Staff OR Farmer ID token OR matching Guest token)
async function authorizeConversationAccess(
  req: AuthRequest,
  conversationId: number
): Promise<{ actorType: 'staff' | 'guest'; profile?: Awaited<ReturnType<typeof verifyFirebaseBearer>> } | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const profile = await verifyFirebaseBearer(authHeader.slice('Bearer '.length).trim());
      if (profile && (profile.role === 'owner' || profile.permissions.canManageChat)) {
        return { actorType: 'staff', profile };
      }
    } catch {
      // Fall through to farmer / guest token check
    }
  }
  const farmerToken = req.headers['x-farmer-token'];
  if (typeof farmerToken === 'string') {
    const farmer = await verifyFarmerBearer(farmerToken);
    if (farmer) {
      const convRows = await db
        .select({ farmerId: conversations.farmerId, farmerLoginId: conversations.farmerLoginId })
        .from(conversations)
        .where(eq(conversations.id, conversationId))
        .limit(1);
      if (
        convRows[0] &&
        (convRows[0].farmerId === farmer.id ||
          (convRows[0].farmerLoginId && convRows[0].farmerLoginId === farmer.loginId))
      ) {
        return { actorType: 'guest' };
      }
    }
  }
  const guestToken = req.headers['x-guest-token'];
  if (typeof guestToken === 'string') {
    const cids = verifyGuestSession(guestToken);
    if (cids && cids.includes(conversationId)) {
      return { actorType: 'guest' };
    }
  }
  return null;
}

app.get('/api/chat/conversations/:id/messages', async (req: AuthRequest, res) => {
  try {
    await withSeed();
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      return res.status(400).json({ error: 'Invalid conversation ID.' });
    }
    const access = await authorizeConversationAccess(req, convId);
    if (!access) {
      return res.status(403).json({ error: 'You do not have access to this conversation.' });
    }

    const convRows = await db
      .select({
        id: conversations.id,
        guestName: conversations.guestName,
        guestMobile: conversations.guestMobile,
        guestVillage: conversations.guestVillage,
        assignedStaffId: conversations.assignedStaffId,
        productId: conversations.productId,
        status: conversations.status,
        recoveryCode: conversations.guestRecoveryCode,
        unreadForStaff: conversations.unreadForStaff,
        unreadForGuest: conversations.unreadForGuest,
        lastMessageAt: conversations.lastMessageAt,
      })
      .from(conversations)
      .where(eq(conversations.id, convId))
      .limit(1);

    if (convRows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const msgRows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(asc(messages.id));

    const msgIds = msgRows.map((m) => m.id);
    const attRows =
      msgIds.length > 0
        ? await db
            .select()
            .from(messageAttachments)
            .where(inArray(messageAttachments.messageId, msgIds))
        : [];

    const attByMsg = new Map<number, typeof attRows>();
    for (const a of attRows) {
      const list = attByMsg.get(a.messageId) || [];
      list.push(a);
      attByMsg.set(a.messageId, list);
    }

    res.json({
      conversation: convRows[0],
      messages: msgRows.map((m) => ({
        ...m,
        attachments: attByMsg.get(m.id) || [],
      })),
    });
  } catch (err) {
    console.error('Fetch messages error:', err);
    res.status(500).json({ error: 'Failed to load messages.' });
  }
});

app.post('/api/chat/conversations/:id/messages', async (req: AuthRequest, res) => {
  try {
    await withSeed();
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      return res.status(400).json({ error: 'Invalid conversation ID.' });
    }
    const access = await authorizeConversationAccess(req, convId);
    if (!access) {
      return res.status(403).json({ error: 'You do not have access to this conversation.' });
    }

    const convRows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, convId))
      .limit(1);
    if (convRows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    const conv = convRows[0];

    const { body, imageUrl, productId } = req.body || {};
    const cleanBody = typeof body === 'string' ? body.trim() : '';
    const cleanImageUrl =
      typeof imageUrl === 'string' && imageUrl.startsWith('/api/uploads/') ? imageUrl : '';

    if (!cleanBody && !cleanImageUrl && !productId) {
      return res.status(400).json({ error: 'Message text, photo, or product enquiry is required.' });
    }

    let linkedProductId: number | null = null;
    if (productId && Number.isInteger(Number(productId))) {
      linkedProductId = Number(productId);
    }

    const senderType = access.actorType;
    const senderName =
      senderType === 'staff' && access.profile ? access.profile.fullName : conv.guestName;
    const senderProfileId =
      senderType === 'staff' && access.profile ? access.profile.id : null;

    const [created] = await db
      .insert(messages)
      .values({
        conversationId: convId,
        senderType,
        senderName,
        senderProfileId,
        body: cleanBody,
        productId: linkedProductId,
        isSeen: false,
      })
      .returning();

    let attachments: Array<typeof messageAttachments.$inferSelect> = [];
    if (cleanImageUrl) {
      const [att] = await db
        .insert(messageAttachments)
        .values({
          messageId: created.id,
          imageUrl: cleanImageUrl,
          fileName: 'photo-attachment.jpg',
          mimeType: 'image/jpeg',
        })
        .returning();
      attachments = [att];
    }

    const [updatedConv] = await db
      .update(conversations)
      .set({
        lastMessageAt: new Date(),
        unreadForStaff:
          senderType === 'guest' ? conv.unreadForStaff + 1 : conv.unreadForStaff,
        unreadForGuest:
          senderType === 'staff' ? conv.unreadForGuest + 1 : conv.unreadForGuest,
      })
      .where(eq(conversations.id, convId))
      .returning();

    const fullMessage = { ...created, attachments };
    broadcastEvent(
      'message:created',
      { conversationId: convId, message: fullMessage },
      { conversationId: convId }
    );
    broadcastEvent(
      'conversation:updated',
      {
        conversation: {
          id: updatedConv.id,
          unreadForStaff: updatedConv.unreadForStaff,
          unreadForGuest: updatedConv.unreadForGuest,
          lastMessageAt: updatedConv.lastMessageAt,
          status: updatedConv.status,
        },
      },
      { conversationId: convId }
    );

    res.status(201).json(fullMessage);
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

app.post('/api/chat/conversations/:id/seen', async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      return res.status(400).json({ error: 'Invalid conversation ID.' });
    }
    const access = await authorizeConversationAccess(req, convId);
    if (!access) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const otherSender = access.actorType === 'staff' ? 'guest' : 'staff';
    await db
      .update(messages)
      .set({ isSeen: true, seenAt: new Date() })
      .where(
        and(
          eq(messages.conversationId, convId),
          eq(messages.senderType, otherSender),
          eq(messages.isSeen, false)
        )
      );

    await db
      .update(conversations)
      .set(
        access.actorType === 'staff'
          ? { unreadForStaff: 0 }
          : { unreadForGuest: 0 }
      )
      .where(eq(conversations.id, convId));

    broadcastEvent(
      'message:seen',
      { conversationId: convId, seenBy: access.actorType },
      { conversationId: convId }
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark seen failed:', err);
    res.status(500).json({ error: 'Failed to mark messages seen.' });
  }
});

// ==========================================
// 4. PROTECTED PORTAL (STAFF & OWNER) ROUTES
// ==========================================

const preLoginCheckBuckets = new Map<string, number[]>();
const loginAttemptBuckets = new Map<string, number[]>();

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizeLoginId(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidLoginId(id: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(id);
}

function isSyntheticLocalEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith('@mahalaxmi.local'));
}

function sanitizeStaffMemberRow(
  row: typeof profiles.$inferSelect,
  perms: unknown = null
) {
  const { passwordHash, userUid: _userUid, ...rest } = row;
  return {
    ...rest,
    email: isSyntheticLocalEmail(row.email) ? '' : row.email,
    loginId: row.loginId || null,
    hasPassword: Boolean(passwordHash),
    permissions: perms,
  };
}

function sanitizeImageAssetUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (
    trimmed.startsWith('/api/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return fallback;
}

// Staff / Owner Login ID + Password Sign-In (rate-limited, timing-safe scrypt verification)
app.post('/api/portal/login', async (req, res) => {
  try {
    await withSeed();

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (loginAttemptBuckets.get(ip) || []).filter((t) => now - t < 60_000);
    if (recent.length >= 15) {
      return res.status(429).json({
        error: 'Too many login attempts. Please wait a minute and try again.',
      });
    }
    recent.push(now);
    loginAttemptBuckets.set(ip, recent);

    const cleanLoginId = normalizeLoginId(req.body?.loginId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!cleanLoginId || !password) {
      return res.status(400).json({ error: 'Login ID and password are required.' });
    }

    const found = await db
      .select()
      .from(profiles)
      .where(sql`lower(${profiles.loginId}) = ${cleanLoginId}`)
      .limit(1);

    const member = found[0];
    if (!member || !member.passwordHash || !verifyPortalPassword(password, member.passwordHash)) {
      return res.status(401).json({ error: 'Invalid Login ID or password.' });
    }

    if (!member.isActive) {
      return res.status(403).json({
        error: 'This portal account is suspended. Contact the Shop Owner.',
      });
    }

    const token = signPortalSession(member.id, member.passwordHash);
    const portalProfile = await buildPortalProfileFromRow(member);

    await logAudit(
      member.id,
      member.loginId || member.email,
      'PORTAL_PASSWORD_LOGIN',
      'profile',
      String(member.id),
      `${member.fullName} signed in with Login ID (${cleanLoginId})`
    );

    res.json({
      token,
      profile: {
        ...portalProfile,
        email: isSyntheticLocalEmail(portalProfile.email) ? '' : portalProfile.email,
      },
    });
  } catch (err) {
    console.error('Portal password login failed:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

// Pre-sign-in login eligibility & role information check (rate-limited, non-sensitive summary)
app.post('/api/portal/check-login', async (req, res) => {
  try {
    await withSeed();

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (preLoginCheckBuckets.get(ip) || []).filter((t) => now - t < 60_000);
    if (recent.length >= 20) {
      return res.status(429).json({
        error: 'Too many login checks. Please wait a minute and try again.',
      });
    }
    recent.push(now);
    preLoginCheckBuckets.set(ip, recent);

    const rawInput =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim().toLowerCase()
        : typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';

    if (!rawInput) {
      return res.status(400).json({ error: 'Please enter a Login ID or Google email address.' });
    }

    const looksLikeEmail = rawInput.includes('@');
    if (looksLikeEmail && !isValidEmailAddress(rawInput)) {
      return res.status(400).json({ error: 'Please enter a valid Google email address or Login ID.' });
    }
    if (!looksLikeEmail && !isValidLoginId(rawInput)) {
      return res.status(400).json({
        error: 'Login ID must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.',
      });
    }

    const found = await db
      .select()
      .from(profiles)
      .where(
        or(
          sql`lower(${profiles.email}) = ${rawInput}`,
          sql`lower(${profiles.loginId}) = ${rawInput}`
        )
      )
      .limit(1);

    if (found.length === 0) {
      if (rawInput === OWNER_EMAIL) {
        return res.json({
          eligible: true,
          status: 'active',
          identifier: rawInput,
          email: rawInput,
          loginId: null,
          hasPasswordLogin: false,
          hasGoogleLogin: true,
          fullName: 'Owner',
          role: 'owner',
          specialty: 'Owner & Principal Agronomist',
          authProvider: 'Google Sign-In',
          modules: [
            'Full Owner Control',
            'Products & Stock',
            'Farmer Registry',
            'Customer Chat',
            'Crop Alerts',
            'Photo Gallery',
            'Staff & Permissions',
            'Reports & Settings',
          ],
          message:
            'Primary Shop Owner account is ready. Click Sign in with Google using this account.',
        });
      }

      return res.json({
        eligible: false,
        status: 'not_registered',
        identifier: rawInput,
        email: looksLikeEmail ? rawInput : null,
        loginId: looksLikeEmail ? null : rawInput,
        hasPasswordLogin: false,
        hasGoogleLogin: false,
        fullName: null,
        role: null,
        specialty: null,
        authProvider: 'Not Registered',
        modules: [],
        message:
          'This Login ID or Google email is not registered yet. Ask the Shop Owner to create or authorize your account under Staff & Permissions.',
      });
    }

    const member = found[0];
    const hasPasswordLogin = Boolean(member.loginId && member.passwordHash);
    const hasGoogleLogin = !isSyntheticLocalEmail(member.email);
    const publicEmail = hasGoogleLogin ? member.email : null;
    const authMethods = [
      hasPasswordLogin ? 'ID & Password' : '',
      hasGoogleLogin ? 'Google Sign-In' : '',
    ]
      .filter(Boolean)
      .join(' or ');

    if (!member.isActive) {
      return res.json({
        eligible: false,
        status: 'suspended',
        identifier: rawInput,
        email: publicEmail,
        loginId: member.loginId || null,
        hasPasswordLogin,
        hasGoogleLogin,
        fullName: member.fullName,
        role: member.role === 'owner' ? 'owner' : 'staff',
        specialty: member.specialty,
        authProvider: authMethods || 'Account Suspended',
        modules: [],
        message:
          'This portal account is currently suspended. Ask the Shop Owner to reactivate access before signing in.',
      });
    }

    const isOwner = member.role === 'owner';
    let modules: string[] = [];
    if (isOwner) {
      modules = [
        'Full Owner Control',
        'Products & Stock',
        'Farmer Registry',
        'Customer Chat',
        'Crop Alerts',
        'Photo Gallery',
        'Staff & Permissions',
        'Reports & Settings',
      ];
    } else {
      const permRows = await db
        .select()
        .from(staffPermissions)
        .where(eq(staffPermissions.profileId, member.id))
        .limit(1);
      const perms = permRows[0];
      if (!perms || perms.canAddProducts || perms.canEditProducts || perms.canDeleteProducts || perms.canChangeStock) {
        modules.push('Products & Stock');
      }
      if (!perms || perms.canRegisterFarmers || perms.canManageFarmers) {
        modules.push('Farmer Registry');
      }
      if (!perms || perms.canManageChat) {
        modules.push('Customer Chat');
      }
      if (perms?.canManageAlerts) {
        modules.push('Crop Alerts');
      }
      if (!perms || perms.canUploadPhotos) {
        modules.push('Photo Gallery');
      }
    }

    return res.json({
      eligible: true,
      status: 'active',
      identifier: rawInput,
      email: publicEmail,
      loginId: member.loginId || null,
      hasPasswordLogin,
      hasGoogleLogin,
      fullName: member.fullName,
      role: isOwner ? 'owner' : 'staff',
      specialty: member.specialty,
      authProvider: authMethods || 'Configured',
      modules,
      message: isOwner
        ? `Verified Owner account. Sign in using ${authMethods || 'your configured credentials'}.`
        : `Verified Staff account. Sign in using ${authMethods || 'your configured credentials'}.`,
    });
  } catch (err) {
    console.error('Pre-login check error:', err);
    res.status(500).json({ error: 'Unable to check login information right now.' });
  }
});

app.get('/api/portal/me', requireStaffAuth, async (req: AuthRequest, res) => {
  const p = req.portalProfile!;
  res.json({
    profile: {
      ...p,
      email: isSyntheticLocalEmail(p.email) ? '' : p.email,
    },
  });
});

// Owner Business Overview + Staff Summary
app.get('/api/portal/overview', requireStaffAuth, async (req: AuthRequest, res) => {
  try {
    await withSeed();
    const todayStr = new Date().toISOString().slice(0, 10);

    const [
      allProds,
      farmersCountRows,
      activeAlertsCountRows,
      staffCountRows,
      allConvs,
      recentAudit,
      staffNotifications,
    ] = await Promise.all([
      db.select({ stockStatus: products.stockStatus }).from(products),
      db.select({ value: count() }).from(farmers),
      db
        .select({ value: count() })
        .from(alerts)
        .where(eq(alerts.status, 'active')),
      db
        .select({ value: count() })
        .from(profiles)
        .where(eq(profiles.isActive, true)),
      db.select().from(conversations),
      db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(25),
      db
        .select()
        .from(notifications)
        .where(or(eq(notifications.audience, 'staff'), eq(notifications.audience, 'owner')))
        .orderBy(desc(notifications.id))
        .limit(15),
    ]);

    const totalProducts = allProds.length;
    const availableProducts = allProds.filter((p) => p.stockStatus === 'in_stock').length;
    const lowStockProducts = allProds.filter((p) => p.stockStatus === 'low_stock').length;
    const outOfStockProducts = allProds.filter((p) => p.stockStatus === 'out_of_stock').length;

    const todaysChats = allConvs.filter(
      (c) => new Date(c.lastMessageAt).toISOString().slice(0, 10) === todayStr
    ).length;
    const unansweredChats = allConvs.filter((c) => c.unreadForStaff > 0).length;

    res.json({
      metrics: {
        totalProducts,
        availableProducts,
        lowStockProducts,
        outOfStockProducts,
        totalFarmers: farmersCountRows[0]?.value ?? 0,
        todaysChats,
        unansweredChats,
        activeAlerts: activeAlertsCountRows[0]?.value ?? 0,
        totalStaff: staffCountRows[0]?.value ?? 0,
      },
      auditLogs: req.portalProfile?.role === 'owner' ? recentAudit : [],
      notifications: staffNotifications,
    });
  } catch (err) {
    console.error('Portal overview error:', err);
    res.status(500).json({ error: 'Failed to load portal overview.' });
  }
});

// Portal Chat Inbox (Staff & Owner)
app.get(
  '/api/portal/conversations',
  requireStaffAuth,
  requirePermission('canManageChat'),
  async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: conversations.id,
          farmerId: conversations.farmerId,
          farmerLoginId: conversations.farmerLoginId,
          guestName: conversations.guestName,
          guestMobile: conversations.guestMobile,
          guestVillage: conversations.guestVillage,
          assignedStaffId: conversations.assignedStaffId,
          productId: conversations.productId,
          status: conversations.status,
          recoveryCode: conversations.guestRecoveryCode,
          unreadForStaff: conversations.unreadForStaff,
          lastMessageAt: conversations.lastMessageAt,
          createdAt: conversations.createdAt,
        })
        .from(conversations)
        .orderBy(desc(conversations.lastMessageAt));
      res.json(rows);
    } catch (err) {
      console.error('Portal conversations error:', err);
      res.status(500).json({ error: 'Failed to load chat inbox.' });
    }
  }
);

app.patch(
  '/api/portal/conversations/:id/status',
  requireStaffAuth,
  requirePermission('canManageChat'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body || {};
      if (!['open', 'resolved'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status.' });
      }
      const [updated] = await db
        .update(conversations)
        .set({ status })
        .where(eq(conversations.id, id))
        .returning();
      res.json(updated);
    } catch (err) {
      console.error('Update conversation status error:', err);
      res.status(500).json({ error: 'Failed to update status.' });
    }
  }
);

// Update own availability
app.patch('/api/portal/availability', requireStaffAuth, async (req: AuthRequest, res) => {
  try {
    const { availability } = req.body || {};
    if (!['available', 'busy', 'offline'].includes(availability)) {
      return res.status(400).json({ error: 'Invalid availability value.' });
    }
    const [updated] = await db
      .update(profiles)
      .set({ availability })
      .where(eq(profiles.id, req.portalProfile!.id))
      .returning();
    broadcastEvent('staff:availability', { profileId: updated.id, availability });
    res.json(updated);
  } catch (err) {
    console.error('Availability update failed:', err);
    res.status(500).json({ error: 'Failed to update availability.' });
  }
});

// Product Management (Permission-based)
app.post(
  '/api/portal/products',
  requireStaffAuth,
  requirePermission('canAddProducts'),
  async (req: AuthRequest, res) => {
    try {
      const {
        categoryId,
        name,
        brand,
        description,
        price,
        unit,
        stockStatus,
        stockQty,
        details,
        safetyInfo,
        isFeatured,
        isNew,
        imageUrl,
      } = req.body || {};

      if (!name || !brand || !categoryId || !description) {
        return res.status(400).json({ error: 'Name, brand, category, and description are required.' });
      }

      const [created] = await db
        .insert(products)
        .values({
          categoryId: Number(categoryId),
          name: String(name).trim(),
          brand: String(brand).trim(),
          description: String(description).trim(),
          price: Math.max(0, Number(price) || 0),
          unit: String(unit || '1 Unit').trim(),
          stockStatus: ['in_stock', 'low_stock', 'out_of_stock'].includes(stockStatus)
            ? stockStatus
            : 'in_stock',
          stockQty: Math.max(0, Number(stockQty) || 0),
          details: String(details || '').trim(),
          safetyInfo: String(safetyInfo || '').trim(),
          isFeatured: Boolean(isFeatured),
          isNew: Boolean(isNew),
          imageUrl: String(imageUrl || ''),
        })
        .returning();

      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'CREATE_PRODUCT',
        'product',
        String(created.id),
        `Added product "${created.name}" (${created.brand})`
      );
      broadcastEvent('product:created', { product: created, updatedAt: new Date().toISOString() });
      res.status(201).json(created);
    } catch (err) {
      console.error('Create product failed:', err);
      res.status(500).json({ error: 'Failed to create product.' });
    }
  }
);

app.patch(
  '/api/portal/products/:id',
  requireStaffAuth,
  requirePermission('canEditProducts'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const {
        categoryId,
        name,
        brand,
        description,
        price,
        unit,
        stockStatus,
        stockQty,
        details,
        safetyInfo,
        isFeatured,
        isNew,
        imageUrl,
      } = req.body || {};

      const [updated] = await db
        .update(products)
        .set({
          ...(categoryId ? { categoryId: Number(categoryId) } : {}),
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(brand !== undefined ? { brand: String(brand).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(price !== undefined ? { price: Math.max(0, Number(price) || 0) } : {}),
          ...(unit !== undefined ? { unit: String(unit).trim() } : {}),
          ...(stockStatus && ['in_stock', 'low_stock', 'out_of_stock'].includes(stockStatus)
            ? { stockStatus }
            : {}),
          ...(stockQty !== undefined ? { stockQty: Math.max(0, Number(stockQty) || 0) } : {}),
          ...(details !== undefined ? { details: String(details).trim() } : {}),
          ...(safetyInfo !== undefined ? { safetyInfo: String(safetyInfo).trim() } : {}),
          ...(isFeatured !== undefined ? { isFeatured: Boolean(isFeatured) } : {}),
          ...(isNew !== undefined ? { isNew: Boolean(isNew) } : {}),
          ...(imageUrl !== undefined ? { imageUrl: String(imageUrl) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(products.id, id))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'UPDATE_PRODUCT',
        'product',
        String(id),
        `Updated product "${updated.name}"`
      );
      broadcastEvent('product:updated', { product: updated, updatedAt: new Date().toISOString() });
      res.json(updated);
    } catch (err) {
      console.error('Update product failed:', err);
      res.status(500).json({ error: 'Failed to update product.' });
    }
  }
);

app.patch(
  '/api/portal/products/:id/stock',
  requireStaffAuth,
  requirePermission('canChangeStock'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { stockStatus, stockQty } = req.body || {};
      if (!['in_stock', 'low_stock', 'out_of_stock'].includes(stockStatus)) {
        return res.status(400).json({ error: 'Invalid stock status.' });
      }
      const [updated] = await db
        .update(products)
        .set({
          stockStatus,
          stockQty: Math.max(0, Number(stockQty) || 0),
          updatedAt: new Date(),
        })
        .where(eq(products.id, id))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'CHANGE_STOCK',
        'product',
        String(id),
        `Set stock for "${updated.name}" to ${stockStatus} (${updated.stockQty})`
      );
      broadcastEvent('product:stock_updated', { product: updated, updatedAt: new Date().toISOString() });
      res.json(updated);
    } catch (err) {
      console.error('Update stock failed:', err);
      res.status(500).json({ error: 'Failed to update stock.' });
    }
  }
);

app.delete(
  '/api/portal/products/:id',
  requireStaffAuth,
  requirePermission('canDeleteProducts'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [deleted] = await db
        .delete(products)
        .where(eq(products.id, id))
        .returning();
      if (!deleted) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'DELETE_PRODUCT',
        'product',
        String(id),
        `Deleted product "${deleted.name}"`
      );
      broadcastEvent('product:deleted', { productId: id, updatedAt: new Date().toISOString() });
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete product failed:', err);
      res.status(500).json({ error: 'Failed to delete product.' });
    }
  }
);

// Farmer Registration & Database (Strictly Staff & Owner Portal Only)
app.get(
  '/api/portal/farmers',
  requireStaffAuth,
  async (req: AuthRequest, res) => {
    try {
      const profile = req.portalProfile!;
      if (
        profile.role !== 'owner' &&
        !profile.permissions.canManageFarmers &&
        !profile.permissions.canRegisterFarmers
      ) {
        return res.status(403).json({ error: 'Not authorized to view farmer registry.' });
      }

      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';

      const allFarmers = await db.select().from(farmers).orderBy(desc(farmers.id));
      const allCrops = await db.select().from(farmerCrops);
      const cropsByFarmer = new Map<number, typeof allCrops>();
      for (const c of allCrops) {
        const list = cropsByFarmer.get(c.farmerId) || [];
        list.push(c);
        cropsByFarmer.set(c.farmerId, list);
      }

      const enriched = allFarmers
        .map(({ passwordHash: _pw, ...safeFarmer }) => ({
          ...safeFarmer,
          crops: cropsByFarmer.get(safeFarmer.id) || [],
        }))
        .filter((f) => {
          if (date && f.registrationDate !== date) return false;
          if (!q) return true;
          const matchBasic =
            f.fullName.toLowerCase().includes(q) ||
            (f.loginId || '').toLowerCase().includes(q) ||
            f.mobile.toLowerCase().includes(q) ||
            f.village.toLowerCase().includes(q) ||
            f.taluka.toLowerCase().includes(q) ||
            f.district.toLowerCase().includes(q);
          const matchCrop = f.crops.some((c) => c.cropName.toLowerCase().includes(q));
          return matchBasic || matchCrop;
        });

      res.json(enriched);
    } catch (err) {
      console.error('Fetch farmers error:', err);
      res.status(500).json({ error: 'Failed to load farmer database.' });
    }
  }
);

app.post(
  '/api/portal/farmers',
  requireStaffAuth,
  requirePermission('canRegisterFarmers'),
  async (req: AuthRequest, res) => {
    try {
      const {
        fullName,
        mobile,
        village,
        taluka,
        district,
        landArea,
        photoUrl,
        notes,
        registrationDate,
        crops,
      } = req.body || {};

      if (!fullName || !mobile || !village) {
        return res.status(400).json({ error: 'Full name, mobile number, and village are required.' });
      }

      const [created] = await db
        .insert(farmers)
        .values({
          fullName: String(fullName).trim(),
          mobile: String(mobile).trim(),
          village: String(village).trim(),
          taluka: String(taluka || '').trim(),
          district: String(district || '').trim(),
          landArea: String(landArea || '').trim(),
          photoUrl: String(photoUrl || '').trim(),
          notes: String(notes || '').trim(),
          registeredByProfileId: req.portalProfile!.id,
          registrationDate:
            typeof registrationDate === 'string' && registrationDate
              ? registrationDate
              : new Date().toISOString().slice(0, 10),
        })
        .returning();

      const cropList = Array.isArray(crops)
        ? crops
            .filter((c: { cropName?: string }) => c && typeof c.cropName === 'string' && c.cropName.trim())
            .map((c: { cropName: string; season?: string; acreage?: string }) => ({
              farmerId: created.id,
              cropName: c.cropName.trim(),
              season: (c.season || 'Kharif').trim(),
              acreage: (c.acreage || '').trim(),
            }))
        : [];

      let savedCrops: Array<typeof farmerCrops.$inferSelect> = [];
      if (cropList.length > 0) {
        savedCrops = await db.insert(farmerCrops).values(cropList).returning();
      }

      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'REGISTER_FARMER',
        'farmer',
        String(created.id),
        `Registered farmer "${created.fullName}" from ${created.village}`
      );

      res.status(201).json({ ...created, crops: savedCrops });
    } catch (err) {
      console.error('Register farmer error:', err);
      res.status(500).json({ error: 'Failed to register farmer.' });
    }
  }
);

app.delete(
  '/api/portal/farmers/:id',
  requireStaffAuth,
  requirePermission('canManageFarmers'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [deleted] = await db.delete(farmers).where(eq(farmers.id, id)).returning();
      if (!deleted) {
        return res.status(404).json({ error: 'Farmer record not found.' });
      }
      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'DELETE_FARMER',
        'farmer',
        String(id),
        `Removed farmer record "${deleted.fullName}"`
      );
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete farmer failed:', err);
      res.status(500).json({ error: 'Failed to delete farmer.' });
    }
  }
);

// Pesticide & Crop Alert Management
app.post(
  '/api/portal/alerts',
  requireStaffAuth,
  requirePermission('canManageAlerts'),
  async (req: AuthRequest, res) => {
    try {
      const {
        title,
        alertType,
        crop,
        villages,
        symptoms,
        advisory,
        recommendedManagement,
        safetyPrecautions,
        alertDate,
        expiryDate,
        imageUrl,
      } = req.body || {};

      if (!title || !alertType || !crop || !villages || !advisory) {
        return res.status(400).json({ error: 'Title, type, crop, villages, and advisory are required.' });
      }

      const [created] = await db
        .insert(alerts)
        .values({
          title: String(title).trim(),
          alertType: String(alertType).trim(),
          crop: String(crop).trim(),
          villages: String(villages).trim(),
          symptoms: String(symptoms || '').trim(),
          advisory: String(advisory).trim(),
          recommendedManagement: String(recommendedManagement || '').trim(),
          safetyPrecautions: String(safetyPrecautions || '').trim(),
          status: 'active',
          alertDate: alertDate || new Date().toISOString().slice(0, 10),
          expiryDate: expiryDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
          publishedByProfileId: req.portalProfile!.id,
          imageUrl: String(imageUrl || ''),
        })
        .returning();

      const [notif] = await db
        .insert(notifications)
        .values({
          audience: 'all',
          title: `Crop Alert: ${created.title}`,
          message: `${created.crop} · Villages: ${created.villages}`,
          type: 'alert',
          linkTarget: `alert:${created.id}`,
          isRead: false,
        })
        .returning();

      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'PUBLISH_ALERT',
        'alert',
        String(created.id),
        `Published alert "${created.title}" for ${created.crop}`
      );

      broadcastEvent('notification:created', { notification: notif });
      res.status(201).json(created);
    } catch (err) {
      console.error('Publish alert failed:', err);
      res.status(500).json({ error: 'Failed to publish crop alert.' });
    }
  }
);

app.patch(
  '/api/portal/alerts/:id',
  requireStaffAuth,
  requirePermission('canManageAlerts'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const body = req.body || {};
      const [updated] = await db
        .update(alerts)
        .set({
          ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
          ...(body.alertType !== undefined ? { alertType: String(body.alertType).trim() } : {}),
          ...(body.crop !== undefined ? { crop: String(body.crop).trim() } : {}),
          ...(body.villages !== undefined ? { villages: String(body.villages).trim() } : {}),
          ...(body.symptoms !== undefined ? { symptoms: String(body.symptoms).trim() } : {}),
          ...(body.advisory !== undefined ? { advisory: String(body.advisory).trim() } : {}),
          ...(body.recommendedManagement !== undefined
            ? { recommendedManagement: String(body.recommendedManagement).trim() }
            : {}),
          ...(body.safetyPrecautions !== undefined
            ? { safetyPrecautions: String(body.safetyPrecautions).trim() }
            : {}),
          ...(body.status && ['active', 'expired'].includes(body.status)
            ? { status: body.status }
            : {}),
          ...(body.expiryDate !== undefined ? { expiryDate: String(body.expiryDate) } : {}),
          ...(body.imageUrl !== undefined ? { imageUrl: String(body.imageUrl) } : {}),
        })
        .where(eq(alerts.id, id))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Alert not found.' });
      }
      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        body.status === 'expired' ? 'EXPIRE_ALERT' : 'UPDATE_ALERT',
        'alert',
        String(id),
        `${body.status === 'expired' ? 'Expired' : 'Updated'} alert "${updated.title}"`
      );
      res.json(updated);
    } catch (err) {
      console.error('Update alert failed:', err);
      res.status(500).json({ error: 'Failed to update alert.' });
    }
  }
);

// Shop Gallery & Photo Management
app.post(
  '/api/portal/gallery',
  requireStaffAuth,
  requirePermission('canUploadPhotos'),
  async (req: AuthRequest, res) => {
    try {
      const { title, category, imageUrl, caption } = req.body || {};
      if (!title || !imageUrl) {
        return res.status(400).json({ error: 'Title and photo are required.' });
      }
      const [created] = await db
        .insert(shopGallery)
        .values({
          title: String(title).trim(),
          category: String(category || 'Storefront').trim(),
          imageUrl: String(imageUrl).trim(),
          caption: String(caption || '').trim(),
          uploadedByProfileId: req.portalProfile!.id,
        })
        .returning();

      await logAudit(
        req.portalProfile!.id,
        req.portalProfile!.email,
        'ADD_GALLERY_PHOTO',
        'gallery',
        String(created.id),
        `Added gallery photo "${created.title}"`
      );
      res.status(201).json(created);
    } catch (err) {
      console.error('Add gallery photo error:', err);
      res.status(500).json({ error: 'Failed to add gallery photo.' });
    }
  }
);

app.delete(
  '/api/portal/gallery/:id',
  requireStaffAuth,
  requireOwner,
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(shopGallery).where(eq(shopGallery.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete gallery error:', err);
      res.status(500).json({ error: 'Failed to remove gallery item.' });
    }
  }
);

// Owner-Only Staff & Permissions Management
app.get('/api/portal/staff', requireStaffAuth, requireOwner, async (_req, res) => {
  try {
    const staffRows = await db.select().from(profiles).orderBy(asc(profiles.id));
    const permRows = await db.select().from(staffPermissions);
    const permByProfile = new Map(permRows.map((p) => [p.profileId, p]));
    res.json(
      staffRows.map((s) => sanitizeStaffMemberRow(s, permByProfile.get(s.id) || null))
    );
  } catch (err) {
    console.error('Fetch staff failed:', err);
    res.status(500).json({ error: 'Failed to load staff roster.' });
  }
});

app.post('/api/portal/staff', requireStaffAuth, requireOwner, async (req: AuthRequest, res) => {
  try {
    const {
      email,
      loginId,
      password,
      fullName,
      role,
      specialty,
      phone,
      bio,
      photoUrl,
      permissions,
    } = req.body || {};

    const cleanFullName = typeof fullName === 'string' ? fullName.trim() : '';
    if (!cleanFullName) {
      return res.status(400).json({ error: 'Full name is required.' });
    }

    const rawEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanLoginId = normalizeLoginId(loginId);
    const rawPassword = typeof password === 'string' ? password : '';

    if (rawEmail && !isValidEmailAddress(rawEmail)) {
      return res.status(400).json({ error: 'Please enter a valid Google email address.' });
    }

    if (cleanLoginId && !isValidLoginId(cleanLoginId)) {
      return res.status(400).json({
        error:
          'Login ID must be 3–32 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
      });
    }

    if (rawPassword && !cleanLoginId) {
      return res.status(400).json({ error: 'Login ID is required when setting a password.' });
    }

    if (cleanLoginId && !rawPassword) {
      return res.status(400).json({
        error: 'Please enter a password (at least 6 characters) for this Login ID.',
      });
    }

    if (rawPassword && rawPassword.length < 6) {
      return res.status(400).json({
        error: 'Password must be at least 6 characters long.',
      });
    }

    if (!rawEmail && (!cleanLoginId || !rawPassword)) {
      return res.status(400).json({
        error: 'Provide either a Login ID + Password, a Google email, or both.',
      });
    }

    const cleanRole: 'staff' | 'owner' = role === 'owner' ? 'owner' : 'staff';
    const effectiveEmail = rawEmail || `${cleanLoginId}@mahalaxmi.local`;

    const existingEmail = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(sql`lower(${profiles.email}) = ${effectiveEmail}`)
      .limit(1);
    if (existingEmail.length > 0) {
      return res.status(409).json({
        error: rawEmail
          ? 'An account with this Google email is already registered in the roster.'
          : 'An internal account with that Login ID already exists.',
      });
    }

    if (cleanLoginId) {
      const existingLogin = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(sql`lower(${profiles.loginId}) = ${cleanLoginId}`)
        .limit(1);
      if (existingLogin.length > 0) {
        return res.status(409).json({
          error: 'This Login ID is already assigned to another account.',
        });
      }
    }

    const cleanPhotoUrl = sanitizeImageAssetUrl(
      photoUrl,
      ''
    );
    const defaultSpecialty = cleanRole === 'owner' ? 'Co-Owner & Operations' : 'Crop Support';

    const [created] = await db
      .insert(profiles)
      .values({
        email: effectiveEmail,
        loginId: cleanLoginId || null,
        passwordHash: rawPassword ? hashPortalPassword(rawPassword) : null,
        fullName: cleanFullName,
        role: cleanRole,
        specialty: String(specialty || defaultSpecialty).trim() || defaultSpecialty,
        availability: 'available',
        phone: String(phone || '').trim(),
        bio: String(bio || '').trim(),
        photoUrl: cleanPhotoUrl,
        isActive: true,
      })
      .returning();

    const p = permissions || {};
    const permValues =
      cleanRole === 'owner'
        ? {
            profileId: created.id,
            canAddProducts: true,
            canEditProducts: true,
            canDeleteProducts: true,
            canChangeStock: true,
            canRegisterFarmers: true,
            canManageFarmers: true,
            canManageAlerts: true,
            canManageChat: true,
            canUploadPhotos: true,
          }
        : {
            profileId: created.id,
            canAddProducts: Boolean(p.canAddProducts),
            canEditProducts: Boolean(p.canEditProducts),
            canDeleteProducts: Boolean(p.canDeleteProducts),
            canChangeStock: p.canChangeStock !== undefined ? Boolean(p.canChangeStock) : true,
            canRegisterFarmers: p.canRegisterFarmers !== undefined ? Boolean(p.canRegisterFarmers) : true,
            canManageFarmers: p.canManageFarmers !== undefined ? Boolean(p.canManageFarmers) : true,
            canManageAlerts: Boolean(p.canManageAlerts),
            canManageChat: p.canManageChat !== undefined ? Boolean(p.canManageChat) : true,
            canUploadPhotos: p.canUploadPhotos !== undefined ? Boolean(p.canUploadPhotos) : true,
          };

    const [savedPerms] = await db
      .insert(staffPermissions)
      .values(permValues)
      .returning();

    const accountLabel = cleanLoginId
      ? rawEmail
        ? `${cleanLoginId} / ${rawEmail}`
        : `ID: ${cleanLoginId}`
      : rawEmail;

    await logAudit(
      req.portalProfile!.id,
      req.portalProfile!.loginId || req.portalProfile!.email,
      cleanRole === 'owner' ? 'ADD_OWNER' : 'ADD_STAFF',
      'profile',
      String(created.id),
      `Added ${cleanRole} "${created.fullName}" (${accountLabel})`
    );
    res.status(201).json(sanitizeStaffMemberRow(created, savedPerms));
  } catch (err) {
    console.error('Add staff/owner failed:', err);
    res.status(500).json({ error: 'Failed to create portal account.' });
  }
});

app.patch('/api/portal/staff/:id', requireStaffAuth, requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid profile ID.' });
    }

    const existingRows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }
    const current = existingRows[0];

    const {
      email,
      loginId,
      password,
      clearPassword,
      fullName,
      role,
      specialty,
      availability,
      phone,
      bio,
      photoUrl,
      isActive,
      permissions,
    } = req.body || {};

    let nextRole = current.role;
    if (role !== undefined) {
      if (role !== 'owner' && role !== 'staff') {
        return res.status(400).json({ error: 'Role must be either owner or staff.' });
      }
      nextRole = role;
    }

    const nextActive = isActive !== undefined ? Boolean(isActive) : current.isActive;

    // Self-lockout protection
    if (id === req.portalProfile!.id) {
      if (nextRole !== 'owner') {
        return res.status(400).json({ error: 'You cannot demote your own active Owner account.' });
      }
      if (!nextActive) {
        return res.status(400).json({ error: 'You cannot suspend your own active Owner account.' });
      }
    }

    // Last active owner protection
    if (current.role === 'owner' && current.isActive && (nextRole !== 'owner' || !nextActive)) {
      const activeOwners = await db
        .select({ value: count() })
        .from(profiles)
        .where(and(eq(profiles.role, 'owner'), eq(profiles.isActive, true)));
      if ((activeOwners[0]?.value ?? 0) <= 1) {
        return res.status(400).json({
          error: 'At least one active Owner account must remain in the portal.',
        });
      }
    }

    let nextLoginId: string | null = current.loginId ?? null;
    if (loginId !== undefined) {
      const normalizedId = normalizeLoginId(loginId);
      if (!normalizedId) {
        nextLoginId = null;
      } else {
        if (!isValidLoginId(normalizedId)) {
          return res.status(400).json({
            error:
              'Login ID must be 3–32 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
          });
        }
        if (normalizedId !== (current.loginId || '').toLowerCase()) {
          const dupLogin = await db
            .select({ id: profiles.id })
            .from(profiles)
            .where(sql`lower(${profiles.loginId}) = ${normalizedId}`)
            .limit(1);
          if (dupLogin.length > 0 && dupLogin[0].id !== id) {
            return res.status(409).json({ error: 'Another account already uses that Login ID.' });
          }
        }
        nextLoginId = normalizedId;
      }
    }

    let nextPasswordHash: string | null = current.passwordHash ?? null;
    let passwordUpdated = false;
    if (clearPassword === true) {
      nextPasswordHash = null;
      passwordUpdated = Boolean(current.passwordHash);
    } else if (typeof password === 'string' && password.length > 0) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }
      if (!nextLoginId) {
        return res.status(400).json({ error: 'Set a Login ID before assigning a password.' });
      }
      nextPasswordHash = hashPortalPassword(password);
      passwordUpdated = true;
    }

    if (nextLoginId && !nextPasswordHash) {
      return res.status(400).json({
        error: 'Set a password (at least 6 characters) for this Login ID, or clear the Login ID.',
      });
    }

    let nextEmail = current.email;
    let emailChanged = false;
    if (email !== undefined) {
      const normalized = String(email).trim().toLowerCase();
      if (!normalized) {
        if (current.email.toLowerCase() === OWNER_EMAIL) {
          return res.status(400).json({ error: 'The primary Owner Google email cannot be removed.' });
        }
        if (!nextLoginId || !nextPasswordHash) {
          return res.status(400).json({
            error: 'Keep a Google email or configure a Login ID and Password for this account.',
          });
        }
        const synthetic = `${nextLoginId}@mahalaxmi.local`;
        if (synthetic !== current.email.toLowerCase()) {
          nextEmail = synthetic;
          emailChanged = true;
        }
      } else {
        if (!isValidEmailAddress(normalized)) {
          return res.status(400).json({ error: 'Please enter a valid Google email address.' });
        }
        if (normalized !== current.email.toLowerCase()) {
          const dup = await db
            .select({ id: profiles.id })
            .from(profiles)
            .where(sql`lower(${profiles.email}) = ${normalized}`)
            .limit(1);
          if (dup.length > 0 && dup[0].id !== id) {
            return res.status(409).json({
              error: 'Another staff or owner account already uses that email.',
            });
          }
          nextEmail = normalized;
          emailChanged = true;
        }
      }
    }

    const hasGoogleMethod = !isSyntheticLocalEmail(nextEmail);
    const hasPasswordMethod = Boolean(nextLoginId && nextPasswordHash);
    if (!hasGoogleMethod && !hasPasswordMethod) {
      return res.status(400).json({
        error: 'Account must retain at least one sign-in method (Login ID + Password or Google email).',
      });
    }

    const [updated] = await db
      .update(profiles)
      .set({
        ...(emailChanged ? { email: nextEmail, userUid: null } : {}),
        ...(loginId !== undefined ? { loginId: nextLoginId } : {}),
        ...(passwordUpdated ? { passwordHash: nextPasswordHash } : {}),
        ...(fullName !== undefined && String(fullName).trim()
          ? { fullName: String(fullName).trim() }
          : {}),
        ...(role !== undefined ? { role: nextRole } : {}),
        ...(specialty !== undefined ? { specialty: String(specialty).trim() } : {}),
        ...(availability !== undefined && ['available', 'busy', 'offline'].includes(availability)
          ? { availability: String(availability) }
          : {}),
        ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
        ...(bio !== undefined ? { bio: String(bio).trim() } : {}),
        ...(photoUrl !== undefined
          ? { photoUrl: sanitizeImageAssetUrl(photoUrl, current.photoUrl) }
          : {}),
        ...(isActive !== undefined ? { isActive: nextActive } : {}),
      })
      .where(eq(profiles.id, id))
      .returning();

    let updatedPerms = null;
    if (updated.role === 'owner') {
      const [permRow] = await db
        .insert(staffPermissions)
        .values({
          profileId: id,
          canAddProducts: true,
          canEditProducts: true,
          canDeleteProducts: true,
          canChangeStock: true,
          canRegisterFarmers: true,
          canManageFarmers: true,
          canManageAlerts: true,
          canManageChat: true,
          canUploadPhotos: true,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: staffPermissions.profileId,
          set: {
            canAddProducts: true,
            canEditProducts: true,
            canDeleteProducts: true,
            canChangeStock: true,
            canRegisterFarmers: true,
            canManageFarmers: true,
            canManageAlerts: true,
            canManageChat: true,
            canUploadPhotos: true,
            updatedAt: new Date(),
          },
        })
        .returning();
      updatedPerms = permRow;
    } else if (permissions) {
      const [permRow] = await db
        .insert(staffPermissions)
        .values({
          profileId: id,
          canAddProducts: Boolean(permissions.canAddProducts),
          canEditProducts: Boolean(permissions.canEditProducts),
          canDeleteProducts: Boolean(permissions.canDeleteProducts),
          canChangeStock: Boolean(permissions.canChangeStock),
          canRegisterFarmers: Boolean(permissions.canRegisterFarmers),
          canManageFarmers: Boolean(permissions.canManageFarmers),
          canManageAlerts: Boolean(permissions.canManageAlerts),
          canManageChat: Boolean(permissions.canManageChat),
          canUploadPhotos: Boolean(permissions.canUploadPhotos),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: staffPermissions.profileId,
          set: {
            canAddProducts: Boolean(permissions.canAddProducts),
            canEditProducts: Boolean(permissions.canEditProducts),
            canDeleteProducts: Boolean(permissions.canDeleteProducts),
            canChangeStock: Boolean(permissions.canChangeStock),
            canRegisterFarmers: Boolean(permissions.canRegisterFarmers),
            canManageFarmers: Boolean(permissions.canManageFarmers),
            canManageAlerts: Boolean(permissions.canManageAlerts),
            canManageChat: Boolean(permissions.canManageChat),
            canUploadPhotos: Boolean(permissions.canUploadPhotos),
            updatedAt: new Date(),
          },
        })
        .returning();
      updatedPerms = permRow;
    } else {
      const permRows = await db
        .select()
        .from(staffPermissions)
        .where(eq(staffPermissions.profileId, id))
        .limit(1);
      updatedPerms = permRows[0] || null;
    }

    await logAudit(
      req.portalProfile!.id,
      req.portalProfile!.loginId || req.portalProfile!.email,
      'UPDATE_STAFF_PROFILE',
      'profile',
      String(id),
      `Updated profile${passwordUpdated ? ', credentials' : ''} & permissions for ${updated.fullName} (${updated.role})`
    );

    res.json(sanitizeStaffMemberRow(updated, updatedPerms));
  } catch (err) {
    console.error('Update staff error:', err);
    res.status(500).json({ error: 'Failed to update staff profile.' });
  }
});

app.delete('/api/portal/staff/:id', requireStaffAuth, requireOwner, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid profile ID.' });
    }
    if (id === req.portalProfile!.id) {
      return res.status(400).json({ error: 'You cannot remove your own currently signed-in account.' });
    }

    const found = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
    if (found.length === 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const target = found[0];

    if (target.email.toLowerCase() === OWNER_EMAIL) {
      return res.status(400).json({
        error: 'The primary Shop Owner account cannot be deleted.',
      });
    }

    if (target.role === 'owner' && target.isActive) {
      const activeOwners = await db
        .select({ value: count() })
        .from(profiles)
        .where(and(eq(profiles.role, 'owner'), eq(profiles.isActive, true)));
      if ((activeOwners[0]?.value ?? 0) <= 1) {
        return res.status(400).json({
          error: 'At least one active Owner account must remain in the portal.',
        });
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(farmers)
        .set({ registeredByProfileId: null })
        .where(eq(farmers.registeredByProfileId, id));
      await tx
        .update(alerts)
        .set({ publishedByProfileId: null })
        .where(eq(alerts.publishedByProfileId, id));
      await tx
        .update(shopGallery)
        .set({ uploadedByProfileId: null })
        .where(eq(shopGallery.uploadedByProfileId, id));
      await tx
        .update(auditLogs)
        .set({ actorProfileId: null })
        .where(eq(auditLogs.actorProfileId, id));
      await tx
        .update(conversations)
        .set({ assignedStaffId: null })
        .where(eq(conversations.assignedStaffId, id));
      await tx
        .update(messages)
        .set({ senderProfileId: null })
        .where(eq(messages.senderProfileId, id));
      await tx
        .delete(conversationParticipants)
        .where(
          and(
            eq(conversationParticipants.participantType, 'staff'),
            eq(conversationParticipants.participantRef, String(id))
          )
        );
      await tx.delete(profiles).where(eq(profiles.id, id));
    });

    await logAudit(
      req.portalProfile!.id,
      req.portalProfile!.email,
      target.role === 'owner' ? 'REMOVE_OWNER' : 'REMOVE_STAFF',
      'profile',
      String(id),
      `Removed ${target.role} account "${target.fullName}" (${target.email})`
    );

    res.json({ ok: true });
  } catch (err) {
    console.error('Delete staff error:', err);
    res.status(500).json({ error: 'Failed to remove staff account.' });
  }
});

// Owner Shop Settings
app.patch('/api/portal/settings', requireStaffAuth, requireOwner, async (req: AuthRequest, res) => {
  try {
    const entries = Object.entries(req.body || {}).filter(
      ([k, v]) => typeof k === 'string' && typeof v === 'string'
    );
    for (const [key, value] of entries) {
      await db
        .insert(appSettings)
        .values({ key, value: String(value).trim(), updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: String(value).trim(), updatedAt: new Date() },
        });
    }
    await logAudit(
      req.portalProfile!.id,
      req.portalProfile!.email,
      'UPDATE_SETTINGS',
      'settings',
      'shop',
      'Updated shop information settings'
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Settings update error:', err);
    res.status(500).json({ error: 'Failed to update shop settings.' });
  }
});

// Owner Publish App Update & Notify Outdated Clients
app.post('/api/portal/app-update', requireStaffAuth, requireOwner, async (req: AuthRequest, res) => {
  try {
    const rawVersion =
      typeof req.body?.latestVersion === 'string' ? req.body.latestVersion.trim() : '';
    const rawNotes =
      typeof req.body?.updateNotes === 'string' ? req.body.updateNotes.trim() : '';
    const forceUpdate = Boolean(req.body?.forceUpdate);

    if (!/^\d+\.\d+\.\d+$/.test(rawVersion)) {
      return res.status(400).json({
        error: 'Enter a semantic version like 1.2.1.',
      });
    }

    const notes =
      rawNotes ||
      'New catalog updates, crop advisories, and performance improvements are ready.';
    const publishedAt = new Date().toISOString();

    const pairs: Array<[string, string]> = [
      ['latestAppVersion', rawVersion],
      ['updateNotes', notes],
      ['updatePublishedAt', publishedAt],
      ['forceUpdate', forceUpdate ? 'true' : 'false'],
    ];

    for (const [key, value] of pairs) {
      await db
        .insert(appSettings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value, updatedAt: new Date() },
        });
    }

    const [notif] = await db
      .insert(notifications)
      .values({
        audience: 'all',
        title: `App Update v${rawVersion} Available`,
        message: `${notes} Connect to Wi-Fi or Internet to auto-update, or tap Update Now.`,
        type: 'system',
        linkTarget: 'update',
        isRead: false,
      })
      .returning();

    await logAudit(
      req.portalProfile!.id,
      req.portalProfile!.email,
      'PUBLISH_APP_UPDATE',
      'app_version',
      rawVersion,
      `Published app update v${rawVersion}: ${notes}`
    );

    const payload = {
      latestVersion: rawVersion,
      updateNotes: notes,
      publishedAt,
      forceUpdate,
    };

    broadcastEvent('app:update-available', payload);
    broadcastEvent('notification:created', { notification: notif });

    res.json(payload);
  } catch (err) {
    console.error('Publish app update error:', err);
    res.status(500).json({ error: 'Failed to publish app update.' });
  }
});

// ==========================================
// 4B. LIVE GOOGLE SEARCH GROUNDED AGRI INTEL
// ==========================================

app.post('/api/agri-search', async (req, res) => {
  try {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const location =
      typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 140) : '';
    const language = req.body?.language === 'mr' ? 'mr' : 'en';

    if (rawQuery.length < 3 || rawQuery.length > 350) {
      return res.status(400).json({
        error: 'Enter an agricultural search question between 3 and 350 characters.',
      });
    }

    const result = await runGroundedAgriSearch({
      query: rawQuery,
      location: location || undefined,
      language,
    });

    res.json(result);
  } catch (err) {
    const statusCode =
      typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    const message =
      err instanceof Error ? err.message : 'Unable to complete live Google Search query.';
    console.error('Agri search grounding error:', err);
    res.status(statusCode).json({ error: message });
  }
});

// ==========================================
// 4C. EXPORT FULL APP SOURCE ZIP ARCHIVE
// ==========================================

app.get('/api/download-app-zip', async (_req, res) => {
  try {
    const zipBuffer = await buildAppSourceZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mahalaxmi-agro-services.zip"'
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(zipBuffer);
  } catch (err) {
    console.error('App ZIP export error:', err);
    res.status(500).json({ error: 'Unable to package application ZIP archive.' });
  }
});

// ==========================================
// 5. VITE DEV MIDDLEWARE / STATIC PROD SERVE
// ==========================================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mahalaxmi Agro Services running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
