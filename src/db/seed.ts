import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { appSettings, categories, profiles, staffPermissions } from './schema.ts';
import { OWNER_EMAIL, hashPortalPassword } from '../middleware/auth.ts';
import { SHOP } from '../shop.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

/**
 * First-run setup for a brand-new database.
 *
 * Only structural data is created here: the product categories, the owner
 * account and the shop's own details (from src/shop.ts).
 *
 * NO products, prices, stock quantities, staff, farmers, alerts or photos are
 * invented. The owner adds the real catalogue from the Portal.
 */
async function runSeed(): Promise<void> {
  const existingCategories = await db.select({ value: count() }).from(categories);
  if ((existingCategories[0]?.value ?? 0) > 0) {
    return;
  }

  // 1. Product categories (names only - no products)
  const categorySeed = [
    { name: 'Fertilizers', slug: 'fertilizers', description: 'Urea, DAP, NPK complex and soil nutrition', sortOrder: 1 },
    { name: 'Insecticides', slug: 'insecticides', description: 'Crop protection against sucking and chewing pests', sortOrder: 2 },
    { name: 'Fungicides', slug: 'fungicides', description: 'Disease management for leaf spot, blight and mildew', sortOrder: 3 },
    { name: 'Herbicides', slug: 'herbicides', description: 'Weed control', sortOrder: 4 },
    { name: 'Seeds', slug: 'seeds', description: 'Field crop and vegetable seeds', sortOrder: 5 },
    { name: 'Micronutrients', slug: 'micronutrients', description: 'Zinc, boron, iron and multi-micronutrient mixtures', sortOrder: 6 },
    { name: 'Water-soluble fertilizers', slug: 'water-soluble-fertilizers', description: 'Drip-grade and foliar fertilizers', sortOrder: 7 },
    { name: 'PGR', slug: 'pgr', description: 'Plant growth regulators', sortOrder: 8 },
    { name: 'Bio products', slug: 'bio-products', description: 'Bio-fertilizers, bio-pesticides and organic inputs', sortOrder: 9 },
    { name: 'Hardware', slug: 'hardware', description: 'Sprayer pumps, valves, fittings and gauges', sortOrder: 10 },
    { name: 'Irrigation', slug: 'irrigation', description: 'Drip, pipes, filters and fertigation parts', sortOrder: 11 },
    { name: 'Agricultural tools', slug: 'agricultural-tools', description: 'Hand tools and farm equipment', sortOrder: 12 },
  ];
  await db.insert(categories).values(categorySeed);

  // 2. Owner account only. The owner can sign in two ways:
  //    - Login ID + password (OWNER_LOGIN_ID / OWNER_INITIAL_PASSWORD, default nevse / 12345678)
  //    - Google, using OWNER_EMAIL
  //    The password is stored only as a salted scrypt hash. CHANGE IT after the first sign-in
  //    (Portal -> Team -> edit the owner). The proprietor's real name can be edited there too.
  const [ownerProfile] = await db
    .insert(profiles)
    .values({
      email: OWNER_EMAIL,
      loginId: (process.env.OWNER_LOGIN_ID || 'nevse').trim().toLowerCase(),
      passwordHash: hashPortalPassword(process.env.OWNER_INITIAL_PASSWORD || '12345678'),
      fullName: 'Owner',
      role: 'owner',
      specialty: 'Shop owner',
      availability: 'available',
      phone: SHOP.phone,
      bio: '',
      photoUrl: '',
      isActive: true,
    })
    .returning();

  await db.insert(staffPermissions).values({
    profileId: ownerProfile.id,
    canAddProducts: true,
    canEditProducts: true,
    canDeleteProducts: true,
    canChangeStock: true,
    canRegisterFarmers: true,
    canManageFarmers: true,
    canManageAlerts: true,
    canManageChat: true,
    canUploadPhotos: true,
  });

  // 3. Shop details. GSTIN, licence numbers and opening hours are NOT on the
  //    signboard, so they are left empty for the owner to enter.
  await db.insert(appSettings).values([
    { key: 'shopName', value: SHOP.nameEn },
    { key: 'shopNameMr', value: SHOP.nameMr },
    { key: 'tagline', value: SHOP.taglineEn },
    { key: 'address', value: SHOP.addressEn },
    { key: 'phone', value: SHOP.phone },
    { key: 'hours', value: '' },
    { key: 'licenseNo', value: '' },
    { key: 'gstin', value: '' },
  ]);
}
