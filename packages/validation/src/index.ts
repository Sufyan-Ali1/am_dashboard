import { z } from "zod";
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const asset = z.string().refine((value) => {
  if (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !value.includes("..")
  )
    return true;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !!url.hostname &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}, "Expected safe local asset path or HTTPS URL");
export const callToActionSchema = z.object({
  label: z.string().min(1).max(100),
  url: asset,
});
export const visualLayerSchema = z.object({
  image_url: asset,
  alt: z.string().max(200).default(""),
  x: z.number().min(-100).max(100).default(0),
  y: z.number().min(-100).max(100).default(0),
  scale: z.number().min(0.1).max(3).default(1),
  rotation: z.number().min(-180).max(180).default(0),
  delay_ms: z.number().int().min(0).max(5000).default(0),
});
export const bannerSchema = z.object({
  title: z.string().max(200),
  image_url: asset.nullable().optional().default(null),
  link_url: asset.nullable().optional().default(null),
  description: z.string().max(2000).default(""),
  visible: z.boolean().default(true),
  presentation: z
    .enum(["static", "layered", "video", "3d-cake"])
    .default("static"),
  animation_enabled: z.boolean().default(true),
  visual_url: asset.nullable().default(null),
  poster_url: asset.nullable().default(null),
  layers: z.array(visualLayerSchema).max(8).default([]),
  primary_cta: callToActionSchema.nullable().default(null),
  secondary_cta: callToActionSchema.nullable().default(null),
});
export const sectionSchema = z.object({
  title: z.string().max(200),
  body: z.string().max(5000),
  kind: z
    .enum([
      "text",
      "categories",
      "featured",
      "category",
      "visual",
      "cake",
      "introduction",
      "fulfilment",
    ])
    .default("text"),
  visible: z.boolean().default(true),
  category_id: z.string().max(36).nullable().default(null),
  visual: bannerSchema.nullable().default(null),
});
export const themeSchema = z.object({
  primary: hex,
  primary_dark: hex,
  secondary: hex,
  background: hex,
  surface: hex,
  text_primary: hex,
  text_secondary: hex,
  silver_accent: hex,
  border: hex,
  button_text: hex,
  button_hover: hex,
  button_disabled: hex,
  font_family: z.enum(["system-ui", "sans-serif", "serif"]),
  border_radius: z.number().min(0).max(48),
  spacing_unit: z.number().int().min(1).max(16),
});
const cakePriceOptionSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  name: z.string().min(1).max(120),
  price_minor: z.number().int().min(0).max(100000000),
  active: z.boolean().default(true),
  description: z.string().max(200).default(""),
  image_url: asset.nullable().default(null),
  image_crop: z
    .array(z.number())
    .length(4)
    .refine((crop) => {
      const [x, y, width, height] = crop as [number, number, number, number];
      return (
        x >= 0 &&
        y >= 0 &&
        width > 0 &&
        height > 0 &&
        x + width <= 100.000001 &&
        y + height <= 100.000001
      );
    }, "Image crop must fit within the image")
    .nullable()
    .default(null),
});
const cakePricingSchema = z
  .object({
    enabled: z.boolean().default(false),
    hero_image_url: asset.nullable().default(null),
    sizes: z.array(cakePriceOptionSchema).max(100).default([]),
    flavours: z.array(cakePriceOptionSchema).max(100).default([]),
    groups: z
      .array(
        z.object({
          id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
          name: z.string().min(1).max(120),
          selection: z.enum(["single", "multiple"]).default("single"),
          required: z.boolean().default(false),
          active: z.boolean().default(true),
          options: z.array(cakePriceOptionSchema).max(100).default([]),
        }),
      )
      .max(20)
      .default([]),
  })
  .superRefine((pricing, ctx) => {
    const collections = [
      pricing.sizes,
      pricing.flavours,
      pricing.groups,
      ...pricing.groups.map((g) => g.options),
    ];
    for (const options of collections) {
      if (new Set(options.map((o) => o.id)).size !== options.length)
        ctx.addIssue({
          code: "custom",
          message: "Option IDs must be unique within each list",
        });
    }
    if (pricing.enabled) {
      if (
        !pricing.sizes.some((o) => o.active) ||
        pricing.sizes.some((o) => o.active && o.price_minor <= 0) ||
        !pricing.flavours.some((o) => o.active)
      )
        ctx.addIssue({
          code: "custom",
          message:
            "Enable at least one size with a positive price and one flavour",
        });
      if (
        pricing.groups.some(
          (g) => g.active && g.required && !g.options.some((o) => o.active),
        )
      )
        ctx.addIssue({
          code: "custom",
          message: "Each required group must have an available option",
        });
    }
  });
export const businessConfigSchema = z.object({
  cake_pricing: cakePricingSchema.optional(),
  version: z.number().int().positive(),
  identity: z.object({
    name: z.string().min(1),
    display_name: z.string().min(1),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    business_type: z.string(),
    logo_url: asset.nullable(),
    favicon_url: asset.nullable(),
    tagline: z.string().nullable(),
    description: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.email().max(254).nullable(),
    whatsapp_url: asset.nullable(),
    social_links: z.record(z.string(), asset),
    website_url: asset.nullable(),
    currency: z.string().length(3),
    currency_minor_unit_exponent: z.number().int().min(0).max(4).default(2),
    locale: z.string(),
    timezone: z.string(),
    seo: z.object({ title: z.string(), description: z.string() }),
  }),
  theme: themeSchema,
  content: z.object({
    banners: z.array(bannerSchema).max(20).default([]),
    sections: z.array(sectionSchema).max(20).default([]),
  }),
  settings: z.object({
    demonstration: z.boolean(),
    opening_hours: z.record(z.string(), z.array(z.string())),
    delivery_available: z.boolean(),
    pickup_available: z.boolean(),
    minimum_order_minor: z.number().int().nonnegative(),
    accepted_payment_methods: z.array(
      z.enum(["cash_on_delivery", "pay_at_pickup", "simulated_advance"]),
    ),
    accepting_orders: z.boolean(),
    registration_enabled: z.boolean(),
    booking_lead_hours: z.number().nonnegative(),
  }),
  features: z.object({
    expiry_tracking: z.boolean().default(false),
    custom_cake_booking: z.boolean(),
    home_delivery: z.boolean(),
    store_pickup: z.boolean(),
    guest_checkout: z.boolean().default(true),
    customer_accounts: z.boolean(),
    live_order_tracking: z.boolean(),
    order_notifications: z.boolean(),
    online_payments: z.literal(false),
    special_deals: z.literal(false),
    discount_coupons: z.literal(false),
    loyalty_programme: z.literal(false),
    pos_integration: z.literal(false),
  }),
});
export type BusinessConfig = z.infer<typeof businessConfigSchema>;
export type Theme = z.infer<typeof themeSchema>;
export const eventSchema = z.object({
  type: z.enum([
    "order.created",
    "order.status_updated",
    "cake.updated",
    "product.updated",
    "business.configuration.changed",
  ]),
  resource_id: z.string().optional(),
  version: z.number().optional(),
  occurred_at: z.string().optional(),
});
export type RetailEvent = z.infer<typeof eventSchema>;
