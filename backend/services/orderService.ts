/**
 * Order Service — enterprise business logic for order creation, stock
 * reservation, discount calculation, and inventory audit trails.
 * TypeScript version — pure business logic (no Express dependency).
 */
import { Types } from 'mongoose';
// @ts-ignore - Mongoose models have no TS declarations yet
import Order from '../models/Order.js';
// @ts-ignore - Mongoose models have no TS declarations yet
import Product from '../models/Product.js';
// @ts-ignore - Mongoose models have no TS declarations yet
import Cart from '../models/Cart.js';
// @ts-ignore - Mongoose models have no TS declarations yet
import DiscountCode from '../models/DiscountCode.js';
// @ts-ignore - Mongoose models have no TS declarations yet
import InventoryTransaction from '../models/InventoryTransaction.js';
import { AppError } from '../middleware/errorHandler.ts';

// ---------- Configuration ----------
const FREE_SHIPPING_THRESHOLD = 5000; // KES
const STANDARD_SHIPPING = 350; // KES
const TAX_RATE = 0.16; // 16% VAT (Kenya)

interface CartItemInput {
  product: Types.ObjectId | string;
  variantIndex: number;
  size: string;
  color: string;
  quantity: number;
  price: number;
}

interface ValidatedItem {
  product: any; // Mongoose Product document
  variant: any; // Mongoose variant subdocument
  item: CartItemInput;
}

interface DiscountResult {
  discountCode: string | null;
  discountAmount: number;
}

interface OrderTotals {
  discountCode: string | null;
  discountAmount: number;
  subtotal: number;
  taxable: number;
  taxAmount: number;
  shipping: number;
  total: number;
  savings: number;
}

// ---------- Helpers ----------

const generateOrderNumber = async (): Promise<string> => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const count = await Order.countDocuments({
    orderNumber: new RegExp(`^SP-${year}${month}${day}-`),
  });
  return `SP-${year}${month}${day}-${String(count + 1).padStart(4, '0')}`;
};

const resolveDiscount = async ({
  code,
  subtotal,
}: {
  code: string | undefined;
  subtotal: number;
}): Promise<DiscountResult> => {
  if (!code) return { discountCode: null, discountAmount: 0 };

  const discount = await DiscountCode.findOne({
    code: code.toUpperCase(),
    active: true,
    $or: [
      { expiresAt: null },
      { expiresAt: { $gt: new Date() } },
      { startsAt: null },
      { startsAt: { $lte: new Date() } },
    ],
  });

  if (!discount) {
    throw new AppError(400, 'Invalid or expired discount code', 'INVALID_DISCOUNT');
  }

  if (discount.minSpend && subtotal < discount.minSpend) {
    throw new AppError(
      400,
      `Minimum spend of KSh ${discount.minSpend.toLocaleString('en-KE')} required`,
      'DISCOUNT_MIN_SPEND'
    );
  }

  let discountAmount = 0;
  if (discount.type === 'percentage') {
    discountAmount = Math.round((subtotal * discount.value) / 100);
  } else {
    discountAmount = Math.min(discount.value, subtotal);
  }

  return { discountCode: discount.code, discountAmount };
};

const validateStock = async (items: CartItemInput[]): Promise<ValidatedItem[]> => {
  const validated: ValidatedItem[] = [];
  for (const item of items) {
    const product = await Product.findById(item.product);
    if (!product || !product.active) {
      throw new AppError(404, `Product not found: ${item.product}`, 'PRODUCT_NOT_FOUND');
    }
    const variant = product.variants[item.variantIndex];
    if (!variant) {
      throw new AppError(400, `Invalid variant for ${product.name}`, 'INVALID_VARIANT');
    }
    if (variant.stock < item.quantity && !variant.backorderAllowed) {
      throw new AppError(
        400,
        `Insufficient stock for ${product.name} (${variant.size} / ${variant.color})`,
        'INSUFFICIENT_STOCK'
      );
    }
    validated.push({ product, variant, item });
  }
  return validated;
};

// ---------- Public API ----------

interface CreateOrderInput {
  user: { _id: Types.ObjectId; name: string } | null;
  sessionId: string;
  shippingAddress: {
    label?: string;
    street: string;
    city: string;
    county: string;
    zip?: string;
    country: string;
  };
  discountCode?: string;
  notes?: string;
}

/**
 * Create an order from a cart (authenticated or guest).
 * Validates stock, applies discounts, records inventory transactions,
 * clears the cart, and returns the saved order.
 */
export const createOrderFromCart = async (input: CreateOrderInput) => {
  const { user, sessionId, shippingAddress, discountCode, notes } = input;

  // Resolve cart
  const query = user ? { user: user._id } : { sessionId };
  let cart = await Cart.findOne(query).populate('items.product');
  if (!cart || !(cart as any).items?.length) {
    throw new AppError(400, 'Cart is empty', 'CART_EMPTY');
  }

  // Build and validate items
  const rawItems: CartItemInput[] = (cart as any).items.map((i: any) => ({
    product: (i.product as any)._id || i.product,
    variantIndex: i.variantIndex,
    size: i.size,
    color: i.color,
    quantity: i.quantity,
    price: i.price,
  }));

  const validated = await validateStock(rawItems);

  // Calculate totals
  const subtotal: number = validated.reduce(
    (sum, { item }) => sum + item.price * item.quantity,
    0
  );

  const { discountCode: appliedCode, discountAmount }: DiscountResult = await resolveDiscount({
    code: discountCode,
    subtotal,
  });

  const taxable: number = Math.max(0, subtotal - discountAmount);
  const taxAmount: number = Math.round(taxable * TAX_RATE);
  const shipping: number = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING;
  const total: number = taxable + taxAmount + shipping;

  // Build order items
  const orderItems = validated.map(({ variant, item }) => ({
    product: (variant as any)._id || item.product,
    name: '', // populated below
    size: item.size,
    color: item.color,
    variantIndex: item.variantIndex,
    quantity: item.quantity,
    price: item.price,
    total: (item.price || 0) * item.quantity,
  }));

  // Attach product names
  for (const oi of orderItems) {
    const found = validated.find((v) => String((v.product as any)._id) === String(oi.product));
    oi.name = found?.product.name || '';
  }

  const orderNumber: string = await generateOrderNumber();

  const order = await Order.create({
    user: user ? user._id : null,
    sessionId: user ? null : sessionId,
    orderNumber,
    items: orderItems,
    shippingAddress,
    currency: 'KES',
    subtotal,
    discountCode: appliedCode,
    discountAmount,
    taxAmount,
    shipping,
    total,
    notes,
    payment: { method: 'mpesa', status: 'pending' },
    status: 'pending',
    shippingMethod: 'standard',
  });

  // Record inventory transactions
  for (const { product, variant, item } of validated) {
    const previousStock = variant.stock;
    const newStock = previousStock - item.quantity;

    variant.stock = newStock;
    await product.save();

    await InventoryTransaction.create({
      product: product._id,
      variantIndex: item.variantIndex,
      type: 'sale',
      quantity: -item.quantity,
      previousStock,
      newStock,
      reason: `Order ${orderNumber}`,
      reference: order._id,
      referenceModel: 'Order',
      performedBy: user ? user._id : null,
      performedByName: user ? user.name : 'Guest',
    });
  }

  // Clear cart
  ;(cart as any).items = [];
  await cart.save();

  return order.populate('items.product');
};

interface CancelOrderInput {
  orderId: Types.ObjectId | string;
  userId: Types.ObjectId | string;
}

/**
 * Cancel an order and release reserved stock (only if pending and unpaid).
 */
export const cancelOrder = async ({ orderId, userId }: CancelOrderInput) => {
  const order = await Order.findById(orderId);
  if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');

  if (order.user && order.user.toString() !== userId.toString()) {
    throw new AppError(403, 'Not authorized to cancel this order', 'NOT_AUTHORIZED');
  }
  if (order.status !== 'pending') {
    throw new AppError(400, `Cannot cancel a ${order.status} order`, 'INVALID_ORDER_STATUS');
  }
  if (order.payment.status === 'completed') {
    throw new AppError(400, 'Cannot cancel a paid order', 'ORDER_PAID');
  }

  // Restore stock
  const productIds = order.items.map((i: any) => i.product);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map<string, any>(products.map((p: any) => [p._id.toString(), p]));

  for (const item of order.items) {
    const product = productMap.get(String(item.product));
    if (!product) continue;
    const variant: any = product.variants?.[item.variantIndex];
    if (variant) {
      const prev = variant.stock;
      variant.stock = prev + item.quantity;
      await product.save();
      await InventoryTransaction.create({
        product: product._id,
        variantIndex: item.variantIndex,
        type: 'return',
        quantity: item.quantity,
        previousStock: prev,
        newStock: variant.stock,
        reason: `Order ${order.orderNumber} cancelled`,
        performedBy: userId,
      });
    }
  }

  order.status = 'cancelled';
  await order.save();
  return order;
};

/**
 * Apply a discount code to a subtotal (used by cart/preview endpoints).
 */
export const previewDiscount = async ({
  code,
  subtotal,
}: {
  code: string | undefined;
  subtotal: number;
}): Promise<OrderTotals> => {
  const { discountCode, discountAmount } = await resolveDiscount({
    code,
    subtotal,
  });
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(taxable * TAX_RATE);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING;
  const total = taxable + taxAmount + shipping;

  return {
    discountCode,
    discountAmount,
    subtotal,
    taxable,
    taxAmount,
    shipping,
    total,
    savings: discountAmount,
  };
};
