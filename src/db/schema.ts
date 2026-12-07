import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Authenticated Firebase users (Owner and Staff accounts)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Owner and Staff public & portal profiles
export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').references(() => users.uid),
  email: text('email').notNull().unique(),
  loginId: text('login_id'),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('staff'), // 'owner' | 'staff'
  specialty: text('specialty').notNull().default('Crop Support'),
  availability: text('availability').notNull().default('available'), // 'available' | 'busy' | 'offline'
  phone: text('phone').notNull().default(''),
  bio: text('bio').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Granular staff permissions controlled by Owner
export const staffPermissions = pgTable('staff_permissions', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  canAddProducts: boolean('can_add_products').notNull().default(false),
  canEditProducts: boolean('can_edit_products').notNull().default(false),
  canDeleteProducts: boolean('can_delete_products').notNull().default(false),
  canChangeStock: boolean('can_change_stock').notNull().default(true),
  canRegisterFarmers: boolean('can_register_farmers').notNull().default(true),
  canManageFarmers: boolean('can_manage_farmers').notNull().default(true),
  canManageAlerts: boolean('can_manage_alerts').notNull().default(false),
  canManageChat: boolean('can_manage_chat').notNull().default(true),
  canUploadPhotos: boolean('can_upload_photos').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Product categories (12 core agriculture & hardware categories)
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Products catalog
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  name: text('name').notNull(),
  brand: text('brand').notNull(),
  description: text('description').notNull(),
  price: integer('price').notNull().default(0), // Stored in INR whole rupees
  unit: text('unit').notNull().default('1 Unit'),
  stockStatus: text('stock_status').notNull().default('in_stock'), // 'in_stock' | 'low_stock' | 'out_of_stock'
  stockQty: integer('stock_qty').notNull().default(0),
  details: text('details').notNull().default(''),
  safetyInfo: text('safety_info').notNull().default(''),
  isFeatured: boolean('is_featured').notNull().default(false),
  isNew: boolean('is_new').notNull().default(false),
  imageUrl: text('image_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Additional product images
export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Registered farmers (Staff & Owner portal + Farmer ID chat registration)
export const farmers = pgTable('farmers', {
  id: serial('id').primaryKey(),
  loginId: text('login_id'),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  mobile: text('mobile').notNull(),
  village: text('village').notNull(),
  taluka: text('taluka').notNull().default(''),
  district: text('district').notNull().default(''),
  landArea: text('land_area').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  notes: text('notes').notNull().default(''),
  registeredByProfileId: integer('registered_by_profile_id').references(() => profiles.id),
  registrationDate: text('registration_date').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Farmer crops
export const farmerCrops = pgTable('farmer_crops', {
  id: serial('id').primaryKey(),
  farmerId: integer('farmer_id')
    .references(() => farmers.id, { onDelete: 'cascade' })
    .notNull(),
  cropName: text('crop_name').notNull(),
  season: text('season').notNull().default('Kharif'),
  acreage: text('acreage').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Chat conversations with Farmer ID & secure session isolation
export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  farmerId: integer('farmer_id').references(() => farmers.id, { onDelete: 'set null' }),
  farmerLoginId: text('farmer_login_id').notNull().default(''),
  guestTokenHash: text('guest_token_hash').notNull(),
  guestRecoveryCode: text('guest_recovery_code').notNull().unique(),
  guestName: text('guest_name').notNull(),
  guestMobile: text('guest_mobile').notNull(),
  guestVillage: text('guest_village').notNull().default(''),
  assignedStaffId: integer('assigned_staff_id').references(() => profiles.id),
  productId: integer('product_id').references(() => products.id),
  status: text('status').notNull().default('open'), // 'open' | 'resolved'
  unreadForStaff: integer('unread_for_staff').notNull().default(0),
  unreadForGuest: integer('unread_for_guest').notNull().default(0),
  lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Chat participants
export const conversationParticipants = pgTable('conversation_participants', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  participantType: text('participant_type').notNull(), // 'guest' | 'staff'
  participantRef: text('participant_ref').notNull(),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
});

// Chat messages
export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  senderType: text('sender_type').notNull(), // 'guest' | 'staff'
  senderName: text('sender_name').notNull(),
  senderProfileId: integer('sender_profile_id').references(() => profiles.id),
  body: text('body').notNull().default(''),
  productId: integer('product_id').references(() => products.id),
  isSeen: boolean('is_seen').notNull().default(false),
  seenAt: timestamp('seen_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Message photo/file attachments
export const messageAttachments = pgTable('message_attachments', {
  id: serial('id').primaryKey(),
  messageId: integer('message_id')
    .references(() => messages.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  fileName: text('file_name').notNull().default('attachment.jpg'),
  mimeType: text('mime_type').notNull().default('image/jpeg'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Pesticide & Crop Alerts
export const alerts = pgTable('alerts', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  alertType: text('alert_type').notNull(), // 'pest_outbreak' | 'crop_disease' | 'pesticide_safety' | 'weather_warning' | 'seasonal_advisory' | 'fertilizer_advisory'
  crop: text('crop').notNull(),
  villages: text('villages').notNull(),
  symptoms: text('symptoms').notNull(),
  advisory: text('advisory').notNull(),
  recommendedManagement: text('recommended_management').notNull(),
  safetyPrecautions: text('safety_precautions').notNull(),
  status: text('status').notNull().default('active'), // 'active' | 'expired'
  alertDate: text('alert_date').notNull(), // YYYY-MM-DD
  expiryDate: text('expiry_date').notNull(), // YYYY-MM-DD
  publishedByProfileId: integer('published_by_profile_id').references(() => profiles.id),
  imageUrl: text('image_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Alert photos
export const alertImages = pgTable('alert_images', {
  id: serial('id').primaryKey(),
  alertId: integer('alert_id')
    .references(() => alerts.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  audience: text('audience').notNull().default('all'), // 'all' | 'staff' | 'owner'
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('alert'), // 'alert' | 'chat' | 'stock' | 'system'
  linkTarget: text('link_target').notNull().default(''),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Shop & advisory photo gallery
export const shopGallery = pgTable('shop_gallery', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Storefront'), // 'Storefront' | 'Products' | 'Crop Consultation' | 'Field Visit'
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull().default(''),
  uploadedByProfileId: integer('uploaded_by_profile_id').references(() => profiles.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// App settings
export const appSettings = pgTable('app_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Audit logs for admin & staff actions
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorProfileId: integer('actor_profile_id').references(() => profiles.id),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const profilesRelations = relations(profiles, ({ one }) => ({
  permissions: one(staffPermissions, {
    fields: [profiles.id],
    references: [staffPermissions.profileId],
  }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  images: many(productImages),
}));

export const farmersRelations = relations(farmers, ({ many }) => ({
  crops: many(farmerCrops),
  conversations: many(conversations),
}));

export const farmerCropsRelations = relations(farmerCrops, ({ one }) => ({
  farmer: one(farmers, {
    fields: [farmerCrops.farmerId],
    references: [farmers.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  farmer: one(farmers, {
    fields: [conversations.farmerId],
    references: [farmers.id],
  }),
  assignedStaff: one(profiles, {
    fields: [conversations.assignedStaffId],
    references: [profiles.id],
  }),
  product: one(products, {
    fields: [conversations.productId],
    references: [products.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  attachments: many(messageAttachments),
}));

export const messageAttachmentsRelations = relations(messageAttachments, ({ one }) => ({
  message: one(messages, {
    fields: [messageAttachments.messageId],
    references: [messages.id],
  }),
}));

export const alertsRelations = relations(alerts, ({ many }) => ({
  images: many(alertImages),
}));

export const alertImagesRelations = relations(alertImages, ({ one }) => ({
  alert: one(alerts, {
    fields: [alertImages.alertId],
    references: [alerts.id],
  }),
}));
