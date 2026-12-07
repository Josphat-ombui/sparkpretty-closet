/**
 * Order Service — enterprise business logic for order creation, stock
 * reservation, discount calculation, and inventory audit trails.
 *
 * All functions are pure business logic (no Express dependencies) so they
 * can be unit-tested in isolation and reused by controllers, background jobs,
 * or future APIs.
 */
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Cart from '../models/Cart.js';
import DiscountCode from '../models/DiscountCode.js';
import InventoryTransaction from '../models/InventoryTransaction.js';
import { AppError } from '../middleware/errorHandler.js';

// ---------- Configuration ----------
const FREE_SHIPPING_THRESHOLD = 5000; // KES
const STANDARD_SHIPPING = 350; // KES
const TAX_RATE = 0.16; // 16% VAT (Kenya)

// ---------- Helpers ----------

const generateOrderNumber = async () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const count = await Order.countDocuments({
    orderNumber: new RegExp(`^SP-${year}${month}${day}-`),
  });
  return `SP-${year}${month}${day}-${String(count + 1).padStart(4, '0')}`;
};

const resolveDiscount = async ({ code, subtotal, userId }) => {
  if (!code) return { discountCode: null, discountAmount: 0 };

  const discount = await DiscountCode.findOne({
    code: code.toUpperCase(),
    active: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    $or: [{ startsAt: null }, { startsAt: { $lte: new Date() } }],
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

const validateStock = async (items) => {
  const validated = [];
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

const recordInventoryTransactions = async ({
  validatedItems,
  orderId,
  performedBy,
  performedByName,
  type = 'sale',
}) => {
  for (const { product, variant, item } of validatedItems) {
    const previousStock = variant.stock;
    const newStock = previousStock - item.quantity;

    variant.stock = newStock;
    await product.save();

    await InventoryTransaction.create({
      product: product._id,
      variantIndex: item.variantIndex,
      type,
      quantity: -item.quantity,
      previousStock,
      newStock,
      reason: `Order ${orderId}`,
      reference: orderId,
      referenceModel: 'Order',
      performedBy,
      performedByName,
    });
  }
};

const releaseStock = async ({ validatedItems, performedBy, performedByName, reason }) => {
  for (const { product, variant, item } of validatedItems) {
    const previousStock = variant.stock;
    variant.stock = previousStock + item.quantity;
    await product.save();

    await InventoryTransaction.create({
      product: product._id,
      variantIndex: item.variantIndex,
      type: 'release',
      quantity: item.quantity,
      previousStock,
      newStock: variant.stock,
      reason,
      performedBy,
      performedByName,
    });
  }
};

// ---------- Public API ----------

/**
 * Create an order from a cart (authenticated or guest).
 * Validates stock, applies discounts, records inventory transactions,
 * clears the cart, and returns the saved order.
 */
export const createOrderFromCart = async ({
  user,
  sessionId,
  shippingAddress,
  discountCode,
  notes,
}) => {
  // Resolve cart
  const query = user ? { user: user._id } : { sessionId };
  let cart = await Cart.findOne(query).populate('items.product');
  if (!cart || cart.items.length === 0) {
    throw new AppError(400, 'Cart is empty', 'CART_EMPTY');
  }

  // Build and validate items
  const rawItems = cart.items.map((i) => ({
    product: i.product._id,
    variantIndex: i.variantIndex,
    size: i.size,
    color: i.color,
    quantity: i.quantity,
    price: i.price,
  }));

  const validated = await validateStock(rawItems);

  // Calculate totals
  const subtotal = validated.reduce(
    (sum, { item }) => sum + item.price * item.quantity,
    0
  );

  const { discountCode: appliedCode, discountAmount } = await resolveDiscount({
    code: discountCode,
    subtotal,
    userId: user ? user._id : null,
  });

  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(taxable * TAX_RATE);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING;
  const total = taxable + taxAmount + shipping;

  // Build order items
  const orderItems = validated.map(({ variant, item }) => ({
    product: variant._id || item.product,
    name: variant._id ? '' : '', // populated below
    size: item.size,
    color: item.color,
    variantIndex: item.variantIndex,
    quantity: item.quantity,
    price: item.price,
    total: item.price * item.quantity,
  }));

  // Attach product names
  for (const oi of orderItems) {
    const prod = validated.find((v) => String(v.product._id) === String(oi.product)).product;
    oi.name = prod.name;
  }

  const orderNumber = await generateOrderNumber();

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
  await recordInventoryTransactions({
    validatedItems: validated,
    orderId: order._id,
    performedBy: user ? user._id : null,
    performedByName: user ? user.name : 'Guest',
  });

  // Clear cart
  cart.items = [];
  await cart.save();

  return order.populate('items.product');
};

/**
 * Cancel an order and release reserved stock (only if pending and unpaid).
 */
export const cancelOrder = async ({ orderId, userId }) => {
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
  const productIds = order.items.map((i) => i.product);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  for (const item of order.items) {
    const product = productMap.get(String(item.product));
    if (!product) continue;
    const variant = product.variants[item.variantIndex];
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
export const previewDiscount = async ({ code, subtotal }) => {
  const { discountCode, discountAmount } = await resolveDiscount({
    code,
    subtotal,
    userId: null,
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
