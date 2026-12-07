/**
 * Enterprise Zod validators for Sparkpretty Closet — TypeScript.
 * Each schema exports a `.parse` / `.safeParse` ready object.
 */
import { z, ZodTypeAny } from 'zod';
import { Request, Response, NextFunction } from 'express';

export type ValidatedRequest = {
  body?: Record<string, unknown>;
  query?: Record<string, unknown>;
  params?: Record<string, unknown>;
};

const objectId = z.string().min(1).max(255).refine(
  (v) => /^[0-9a-fA-F]{24}$/.test(v),
  { message: 'Invalid ObjectId format' },
);

const positiveNumber = z.number().positive().finite();
const nonNegativeNumber = z.number().nonnegative().finite();

// ---------- Auth ----------
export const registerSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    name: z.string().min(2).max(100).trim(),
    email: z.string().email().toLowerCase().trim(),
    password: z.string().min(8).max(128),
    phone: z.string().optional(),
  }),
};

export const loginSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    email: z.string().email().toLowerCase().trim(),
    password: z.string().min(1),
  }),
};

// ---------- Products ----------
export const productSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    name: z.string().min(2).max(200).trim(),
    slug: z.string().min(2).max(200).trim().optional(),
    description: z.string().optional(),
    details: z.string().optional(),
    category: objectId,
    featured: z.boolean().optional(),
    active: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
    collection: z.string().optional(),
    material: z.string().optional(),
    careInstructions: z.string().optional(),
    weight: nonNegativeNumber.optional(),
    deliveryEstimate: z.string().optional(),
    metaTitle: z.string().optional(),
    metaDescription: z.string().optional(),
    variants: z.array(
      z.object({
        size: z.string().min(1).max(50),
        color: z.string().min(1).max(50),
        colorHex: z.string().optional(),
        material: z.string().optional(),
        price: positiveNumber,
        salePrice: nonNegativeNumber.optional(),
        sku: z.string().min(1).max(100).optional(),
        stock: nonNegativeNumber,
        lowStockThreshold: nonNegativeNumber.optional(),
        backorderAllowed: z.boolean().optional(),
        images: z.array(z.string().url()).optional(),
      })
    ).min(1),
  }),
};

export const productQuerySchema: Record<string, ZodTypeAny> = {
  query: z.object({
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
    search: z.string().optional(),
    category: z.string().optional(),
    size: z.string().optional(),
    color: z.string().optional(),
    material: z.string().optional(),
    minPrice: z.coerce.number().nonnegative().optional(),
    maxPrice: z.coerce.number().nonnegative().optional(),
    featured: z.enum(['true', 'false']).optional(),
    sort: z.string().optional(),
  }),
};

// ---------- Cart ----------
export const cartAddSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    productId: objectId,
    variantIndex: z.coerce.number().int().nonnegative(),
    quantity: z.coerce.number().int().min(1).max(100).default(1),
  }),
};

export const cartUpdateSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    itemId: objectId,
    quantity: z.coerce.number().int().min(0).max(100),
  }),
};

// ---------- Orders ----------
export const orderCreateSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    shippingAddress: z.object({
      label: z.string().optional(),
      street: z.string().min(1),
      city: z.string().min(1),
      county: z.string().min(1),
      zip: z.string().optional(),
      country: z.string().default('Kenya'),
    }),
    items: z.array(
      z.object({
        product: objectId,
        variantIndex: z.coerce.number().int().nonnegative(),
        size: z.string().min(1),
        color: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(100),
        price: nonNegativeNumber,
      })
    ).min(1),
    discountCode: z.string().optional(),
    notes: z.string().optional(),
  }),
};

export const orderStatusSchema: Record<string, ZodTypeAny> = {
  params: z.object({ id: objectId }),
  body: z.object({
    status: z.enum(['pending', 'paid', 'shipped', 'delivered', 'cancelled']),
  }),
};

// ---------- Categories ----------
export const categorySchema: Record<string, ZodTypeAny> = {
  body: z.object({
    name: z.string().min(2).max(100).trim(),
    slug: z.string().min(2).max(100).trim().optional(),
    description: z.string().optional(),
    image: z.string().url().optional(),
    order: nonNegativeNumber.optional(),
  }),
};

// ---------- Settings / Content ----------
export const settingSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    value: z.any(),
    type: z.enum(['text', 'textarea', 'number', 'boolean', 'json', 'image']).optional(),
    group: z.string().optional(),
    section: z.string().optional(),
    label: z.string().optional(),
    description: z.string().optional(),
    placeholder: z.string().optional(),
    enabled: z.boolean().optional(),
  }),
};

// ---------- Discount ----------
export const discountCodeSchema: Record<string, ZodTypeAny> = {
  body: z.object({
    code: z.string().min(3).max(50).toUpperCase().trim(),
    type: z.enum(['percentage', 'fixed']),
    value: positiveNumber,
    minSpend: nonNegativeNumber.optional(),
    maxUses: nonNegativeNumber.optional(),
    perCustomerLimit: nonNegativeNumber.optional(),
    startsAt: z.string().datetime().optional(),
    expiresAt: z.string().datetime().optional(),
    applicableCategories: z.array(objectId).optional(),
    applicableProducts: z.array(objectId).optional(),
  }),
};

// ---------- Generic ID param ----------
export const idParamSchema: ZodTypeAny = z.object({
  params: z.object({ id: objectId }),
});

export const slugParamSchema: ZodTypeAny = z.object({
  params: z.object({ slug: z.string().min(1) }),
});

/**
 * Validation middleware factory.
 * Usage: router.post('/', validate(createSchema), controller);
 * Schema shape: { body?: ZodSchema, query?: ZodSchema, params?: ZodSchema }
 */
export const validate = (schema: Record<string, ZodTypeAny>) => (
  req: Request & { validated?: ValidatedRequest },
  _res: Response,
  next: NextFunction,
): void => {
  const data: ValidatedRequest = {};
  if (schema.body) data.body = schema.body.parse(req.body);
  if (schema.query) data.query = schema.query.parse(req.query);
  if (schema.params) data.params = schema.params.parse(req.params);

  req.validated = data;
  next();
};

