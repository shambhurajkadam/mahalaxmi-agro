import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { SHOP } from '../shop.ts';
import { db } from '../db/index.ts';
import { users, profiles, staffPermissions, farmers } from '../db/schema.ts';

export const OWNER_EMAIL = SHOP.ownerEmail;

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export interface StaffPermissionFlags {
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

export interface PortalProfile {
  id: number;
  userUid: string | null;
  email: string;
  loginId: string | null;
  hasPassword: boolean;
  fullName: string;
  role: string;
  specialty: string;
  availability: string;
  phone: string;
  bio: string;
  photoUrl: string;
  isActive: boolean;
  permissions: StaffPermissionFlags;
}

export interface FarmerSessionProfile {
  id: number;
  loginId: string;
  fullName: string;
  mobile: string;
  village: string;
  taluka: string;
  district: string;
  landArea: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: {
    uid: string;
    email: string;
    name?: string;
    picture?: string;
  };
  portalProfile?: PortalProfile;
  guestSession?: {
    conversationIds: number[];
    mobile?: string;
  };
}

const DEFAULT_OWNER_PERMISSIONS: StaffPermissionFlags = {
  canAddProducts: true,
  canEditProducts: true,
  canDeleteProducts: true,
  canChangeStock: true,
  canRegisterFarmers: true,
  canManageFarmers: true,
  canManageAlerts: true,
  canManageChat: true,
  canUploadPhotos: true,
};

const DEFAULT_STAFF_PERMISSIONS: StaffPermissionFlags = {
  canAddProducts: false,
  canEditProducts: false,
  canDeleteProducts: false,
  canChangeStock: true,
  canRegisterFarmers: true,
  canManageFarmers: true,
  canManageAlerts: false,
  canManageChat: true,
  canUploadPhotos: true,
};

export function hashPortalPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export function verifyPortalPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const expected = Buffer.from(hexHash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return (
      expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
    );
  } catch {
    return false;
  }
}

function passwordVersionFingerprint(passwordHash: string | null | undefined): string {
  return crypto
    .createHash('sha256')
    .update(passwordHash || '')
    .digest('hex')
    .slice(0, 16);
}

const PORTAL_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const FARMER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function signPortalSession(profileId: number, passwordHash: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      pid: profileId,
      pv: passwordVersionFingerprint(passwordHash),
      iat: Date.now(),
      exp: Date.now() + PORTAL_TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `portal.${payload}.${sig}`;
}

function verifyPortalSessionToken(
  token: string
): { profileId: number; pv: string } | null {
  if (!token || !token.startsWith('portal.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof parsed.pid !== 'number' ||
      !Number.isInteger(parsed.pid) ||
      typeof parsed.pv !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return { profileId: parsed.pid, pv: parsed.pv };
  } catch {
    return null;
  }
}

export function signFarmerSession(farmerId: number, passwordHash: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      fid: farmerId,
      pv: passwordVersionFingerprint(passwordHash),
      iat: Date.now(),
      exp: Date.now() + FARMER_TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `farmer.${payload}.${sig}`;
}

function verifyFarmerSessionToken(
  token: string
): { farmerId: number; pv: string } | null {
  if (!token || !token.startsWith('farmer.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof parsed.fid !== 'number' ||
      !Number.isInteger(parsed.fid) ||
      typeof parsed.pv !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return { farmerId: parsed.fid, pv: parsed.pv };
  } catch {
    return null;
  }
}

export async function verifyFarmerBearer(token: string): Promise<FarmerSessionProfile | null> {
  if (!token) return null;
  const parsed = verifyFarmerSessionToken(token);
  if (!parsed) return null;
  const rows = await db
    .select()
    .from(farmers)
    .where(eq(farmers.id, parsed.farmerId))
    .limit(1);
  const row = rows[0];
  if (!row || !row.loginId || !row.passwordHash) return null;
  if (passwordVersionFingerprint(row.passwordHash) !== parsed.pv) {
    return null;
  }
  return {
    id: row.id,
    loginId: row.loginId,
    fullName: row.fullName,
    mobile: row.mobile,
    village: row.village,
    taluka: row.taluka,
    district: row.district,
    landArea: row.landArea,
  };
}

export async function buildPortalProfileFromRow(
  profile: typeof profiles.$inferSelect
): Promise<PortalProfile> {
  const base = {
    id: profile.id,
    userUid: profile.userUid,
    email: profile.email,
    loginId: profile.loginId ?? null,
    hasPassword: Boolean(profile.passwordHash),
    fullName: profile.fullName,
    role: profile.role,
    specialty: profile.specialty,
    availability: profile.availability,
    phone: profile.phone,
    bio: profile.bio,
    photoUrl: profile.photoUrl,
    isActive: profile.isActive,
  };

  if (profile.role === 'owner') {
    return {
      ...base,
      permissions: DEFAULT_OWNER_PERMISSIONS,
    };
  }

  const permsRows = await db
    .select()
    .from(staffPermissions)
    .where(eq(staffPermissions.profileId, profile.id))
    .limit(1);

  const perms = permsRows[0]
    ? {
        canAddProducts: permsRows[0].canAddProducts,
        canEditProducts: permsRows[0].canEditProducts,
        canDeleteProducts: permsRows[0].canDeleteProducts,
        canChangeStock: permsRows[0].canChangeStock,
        canRegisterFarmers: permsRows[0].canRegisterFarmers,
        canManageFarmers: permsRows[0].canManageFarmers,
        canManageAlerts: permsRows[0].canManageAlerts,
        canManageChat: permsRows[0].canManageChat,
        canUploadPhotos: permsRows[0].canUploadPhotos,
      }
    : DEFAULT_STAFF_PERMISSIONS;

  return {
    ...base,
    permissions: perms,
  };
}

export async function resolvePortalProfile(
  uid: string,
  email: string,
  displayName?: string,
  photoUrl?: string
): Promise<PortalProfile | null> {
  const normalizedEmail = email.trim().toLowerCase();

  await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      displayName: displayName || null,
      photoUrl: photoUrl || null,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        displayName: displayName || null,
        photoUrl: photoUrl || null,
      },
    });

  let existing = await db
    .select()
    .from(profiles)
    .where(sql`lower(${profiles.email}) = ${normalizedEmail}`)
    .limit(1);

  if (existing.length === 0 && normalizedEmail === OWNER_EMAIL) {
    const [inserted] = await db
      .insert(profiles)
      .values({
        userUid: uid,
        email: normalizedEmail,
        fullName: displayName || 'Owner',
        role: 'owner',
        specialty: 'Owner & Principal Agronomist',
        availability: 'available',
        photoUrl: photoUrl || '',
        isActive: true,
      })
      .returning();
    await db
      .insert(staffPermissions)
      .values({ profileId: inserted.id, ...DEFAULT_OWNER_PERMISSIONS })
      .onConflictDoNothing();
    existing = [inserted];
  }

  if (existing.length === 0) {
    return null;
  }

  const profile = existing[0];
  if (!profile.isActive) {
    return null;
  }

  if (profile.userUid !== uid) {
    await db
      .update(profiles)
      .set({ userUid: uid })
      .where(eq(profiles.id, profile.id));
    profile.userUid = uid;
  }

  return buildPortalProfileFromRow(profile);
}

export async function verifyPortalBearer(token: string): Promise<PortalProfile | null> {
  if (!token) return null;
  if (token.startsWith('portal.')) {
    const parsed = verifyPortalSessionToken(token);
    if (!parsed) return null;
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, parsed.profileId))
      .limit(1);
    const row = rows[0];
    if (!row || !row.isActive || !row.passwordHash) return null;
    if (passwordVersionFingerprint(row.passwordHash) !== parsed.pv) {
      return null;
    }
    return buildPortalProfileFromRow(row);
  }

  const decoded = await adminAuth.verifyIdToken(token);
  const email = decoded.email;
  if (!email) {
    return null;
  }
  return resolvePortalProfile(decoded.uid, email, decoded.name, decoded.picture);
}

export const verifyFirebaseBearer = verifyPortalBearer;

export const requireStaffAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sign in required to access the staff portal.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    if (token.startsWith('portal.')) {
      const profile = await verifyPortalBearer(token);
      if (!profile) {
        return res.status(401).json({
          error: 'Invalid or expired Login ID session. Please sign in again.',
        });
      }
      req.portalProfile = profile;
      return next();
    }

    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(401).json({ error: 'Verified email required.' });
    }
    const profile = await resolvePortalProfile(
      decoded.uid,
      decoded.email,
      decoded.name,
      decoded.picture
    );
    if (!profile) {
      return res.status(403).json({
        error:
          'This Google account is not authorized for the Staff & Owner Portal. Ask the Shop Owner to add your email.',
      });
    }
    req.firebaseUser = {
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      picture: decoded.picture,
    };
    req.portalProfile = profile;
    next();
  } catch (err) {
    console.error('Portal authentication verification failed:', err);
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const requireOwner = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.portalProfile || req.portalProfile.role !== 'owner') {
    return res.status(403).json({ error: 'Owner authorization required for this action.' });
  }
  next();
};

export const requirePermission = (perm: keyof StaffPermissionFlags) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const profile = req.portalProfile;
    if (!profile) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (profile.role === 'owner' || profile.permissions[perm]) {
      return next();
    }
    return res.status(403).json({
      error: `Missing required staff permission: ${perm}`,
    });
  };
};

// Signed Guest Chat Tokens (stateless HMAC-SHA256 for multi-conversation isolation)
export function hashGuestSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

export function signGuestSession(conversationIds: number[]): string {
  const uniqueIds = Array.from(new Set(conversationIds.filter((id) => Number.isInteger(id) && id > 0)));
  const payload = Buffer.from(
    JSON.stringify({
      cids: uniqueIds,
      iat: Date.now(),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyGuestSession(token: string): number[] | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed.cids)) return null;
    return parsed.cids.filter((n: unknown) => typeof n === 'number' && Number.isInteger(n));
  } catch {
    return null;
  }
}

export function generateRecoveryCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'KRS-';
  const bytes = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}
