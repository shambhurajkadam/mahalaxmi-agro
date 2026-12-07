/**
 * Single source of truth for the shop's identity.
 * Used by both the browser app and the Express server.
 *
 * Name, phone and address are taken from the shop's signboard.
 * Anything that is NOT on the signboard (GSTIN, licence numbers, opening hours,
 * exact map coordinates) is left blank or marked approximate on purpose and must
 * be filled in by the owner from Portal -> Settings / the environment variables.
 */

export const SHOP = {
  nameEn: 'Mahalaxmi Agro Services',
  nameMr: 'महालक्ष्मी ॲग्रो सर्व्हिसेस',

  /** Shown to customers, exactly as printed on the signboard. */
  phone: '+91 7774067302',
  /** Digits only, with country code - for wa.me / tel: links. */
  phoneDigits: '917774067302',

  addressEn: 'Wathar Ni., Wathar Phata',
  addressMr: 'वाठार नि., वाठार फाटा',

  /** Short district / area line used where the app needs a place name. */
  areaEn: 'Wathar Phata, Satara',
  areaMr: 'वाठार फाटा, सातारा',

  taglineEn: 'Fertilizers, pesticides, seeds and farm supplies',
  taglineMr: 'खते, औषधे, बियाणे व शेती साहित्य',

  /** Google account that is allowed to claim the Owner role. */
  ownerEmail: 'shambhurajkadam6051@gmail.com',

  /**
   * APPROXIMATE map centre (Phaltan area, Satara district) used only to
   * pre-select weather and "nearby" results. It is NOT the exact shop pin.
   * Server override: set SHOP_LAT and SHOP_LNG in the environment.
   */
  approxLat: 17.9916,
  approxLng: 74.4306,

  /** Prefix for every localStorage / window key the app writes. */
  storagePrefix: 'mahalaxmi',
} as const;

export const SHOP_TEL_HREF = `tel:${SHOP.phone.replace(/\s+/g, '')}`;
export const SHOP_WHATSAPP_HREF = `https://wa.me/${SHOP.phoneDigits}`;
export const SHOP_SLUG = 'mahalaxmi-agro-services';
