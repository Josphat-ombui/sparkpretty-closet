import { Router } from 'express';
import Order from '../models/Order.js';
import { optionalAuth } from '../middleware/auth.js';
import { validate, orderCreateSchema, orderStatusSchema, idParamSchema } from '../utils/validators.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { createOrderFromCart, cancelOrder, previewDiscount } from '../services/orderService.ts';

const router = Router();

router.use(optionalAuth);

const getSessionId = (req) => req.headers['x-session-id'] || 'anonymous';

// ---------- Preview: calculate totals with optional discount ----------
router.post(
  '/preview',
  asyncHandler(async (req, res) => {
    const { subtotal, discountCode } = req.body;
    if (!subtotal || isNaN(Number(subtotal))) {
      throw new AppError(400, 'Subtotal is required', 'SUBTOTAL_REQUIRED');
    }
    const preview = await previewDiscount({
      code: discountCode,
      subtotal: Number(subtotal),
    });
    res.json({ success: true, data: preview });
  })
);

// ---------- Create order from cart ----------
router.post(
  '/',
  validate(orderCreateSchema),
  asyncHandler(async (req, res) => {
    const { shippingAddress, discountCode, notes } = req.validated.body;
    const order = await createOrderFromCart({
      user: req.user,
      sessionId: getSessionId(req),
      shippingAddress,
      discountCode,
      notes,
    });
    res.status(201).json({ success: true, data: order });
  })
);

// ---------- List orders (auth: own orders; admin: all via /api/admin/orders) ----------
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = req.user
      ? { user: req.user._id }
      : { sessionId: getSessionId(req) };
    const orders = await Order.find(filter).sort('-createdAt');
    res.json({ success: true, data: orders });
  })
);

// ---------- Get single order ----------
router.get(
  '/:id',
  validate(idParamSchema),
  asyncHandler(async (req, res) => {
    const filter = { _id: req.validated.params.id };
    if (req.user) filter.user = req.user._id;
    else filter.sessionId = getSessionId(req);

    const order = await Order.findOne(filter);
    if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
    res.json({ success: true, data: order });
  })
);

// ---------- Cancel order ----------
router.post(
  '/:id/cancel',
  validate(idParamSchema),
  asyncHandler(async (req, res) => {
    const order = await cancelOrder({
      orderId: req.validated.params.id,
      userId: req.user ? req.user._id : null,
    });
    res.json({ success: true, data: order });
  })
);

// ---------- Apply discount to order (preview only; persisted on create) ----------
router.post(
  '/:id/apply-discount',
  validate(idParamSchema),
  asyncHandler(async (req, res) => {
    const { code } = req.body;
    const order = await Order.findOne({
      _id: req.validated.params.id,
      ...(req.user ? { user: req.user._id } : { sessionId: getSessionId(req) }),
    });
    if (!order) throw new AppError(404, 'Order not found', 'ORDER_NOT_FOUND');
    if (order.payment.status === 'completed') {
      throw new AppError(400, 'Cannot modify a paid order', 'ORDER_PAID');
    }
    const preview = await previewDiscount({ code, subtotal: order.subtotal });
    res.json({ success: true, data: preview });
  })
);

export default router;
