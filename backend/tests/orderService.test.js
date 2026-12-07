/**
 * Unit tests for Order Service — pure business logic.
 * Uses vitest with mocked Mongoose models (no database required).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock all Mongoose models before importing the service ----
vi.mock('../models/Order.js', () => ({
  default: {
    countDocuments: vi.fn(),
    create: vi.fn(),
    find: vi.fn(),
    findOne: vi.fn(),
    findById: vi.fn(),
  },
}));

vi.mock('../models/Product.js', () => ({
  default: {
    findById: vi.fn(),
  },
}));

vi.mock('../models/Cart.js', () => ({
  default: {
    findOne: vi.fn(),
  },
}));

vi.mock('../models/DiscountCode.js', () => ({
  default: {
    findOne: vi.fn(),
  },
}));

vi.mock('../models/InventoryTransaction.js', () => ({
  default: {
    create: vi.fn(),
  },
}));

// Import mocked modules so we can control their return values
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Cart from '../models/Cart.js';
import DiscountCode from '../models/DiscountCode.js';
import InventoryTransaction from '../models/InventoryTransaction.js';

import {
  createOrderFromCart,
  cancelOrder,
  previewDiscount,
} from '../services/orderService.js';

const mockProduct = (variants) => ({
  _id: 'prod-1',
  name: 'Test Dress',
  active: true,
  variants,
  save: vi.fn(),
});

const mockCartItem = (quantity = 2, price = 800) => ({
  _id: 'cart-item-1',
  product: { _id: 'prod-1' },
  variantIndex: 0,
  size: 'M',
  color: 'Red',
  quantity,
  price,
});

describe('Order Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ---------- previewDiscount ----------
  describe('previewDiscount', () => {
    it('returns totals with no discount when code is empty', async () => {
      const result = await previewDiscount({ code: '', subtotal: 5000 });
      expect(result.discountCode).toBeNull();
      expect(result.discountAmount).toBe(0);
      expect(result.subtotal).toBe(5000);
      expect(result.taxAmount).toBe(Math.round(5000 * 0.16));
      expect(result.shipping).toBe(0); // free shipping >= 5000
      expect(result.total).toBe(5000 + Math.round(5000 * 0.16));
    });

    it('applies percentage discount correctly', async () => {
      vi.mocked(DiscountCode.findOne).mockResolvedValue({
        code: 'SAVE20',
        type: 'percentage',
        value: 20,
        minSpend: 0,
      });

      const result = await previewDiscount({ code: 'SAVE20', subtotal: 10000 });
      expect(result.discountCode).toBe('SAVE20');
      expect(result.discountAmount).toBe(2000); // 20% of 10000
      expect(result.taxable).toBe(8000);
      expect(result.shipping).toBe(0);
    });

    it('applies fixed discount correctly', async () => {
      vi.mocked(DiscountCode.findOne).mockResolvedValue({
        code: 'FIX500',
        type: 'fixed',
        value: 500,
        minSpend: 0,
      });

      const result = await previewDiscount({ code: 'FIX500', subtotal: 3000 });
      expect(result.discountAmount).toBe(500);
      expect(result.taxable).toBe(2500);
      expect(result.shipping).toBe(350); // subtotal < 5000
    });

    it('caps fixed discount at subtotal', async () => {
      vi.mocked(DiscountCode.findOne).mockResolvedValue({
        code: 'FIX500',
        type: 'fixed',
        value: 500,
        minSpend: 0,
      });

      const result = await previewDiscount({ code: 'FIX500', subtotal: 300 });
      expect(result.discountAmount).toBe(300);
      expect(result.taxable).toBe(0);
    });

    it('throws on invalid/expired discount code', async () => {
      vi.mocked(DiscountCode.findOne).mockResolvedValue(null);

      await expect(
        previewDiscount({ code: 'INVALID', subtotal: 1000 })
      ).rejects.toThrow('Invalid or expired discount code');
    });

    it('throws when min spend not met', async () => {
      vi.mocked(DiscountCode.findOne).mockResolvedValue({
        code: 'BIGSAVE',
        type: 'percentage',
        value: 20,
        minSpend: 5000,
      });

      await expect(
        previewDiscount({ code: 'BIGSAVE', subtotal: 1000 })
      ).rejects.toThrow('Minimum spend');
    });
  });

  // ---------- validateStock ----------
  describe('validateStock', () => {
    // validateStock is not exported; test via createOrderFromCart integration
    it('creates order with correct totals', async () => {
      const product = mockProduct([
        { size: 'M', color: 'Red', stock: 10, price: 1000, salePrice: 800 },
      ]);
      const cart = {
        items: [mockCartItem(2, 800)],
        _id: 'cart-1',
        save: vi.fn(),
        populate: vi.fn().mockReturnValue(this),
      };

      // Mock findOne to return a Query-like object with .populate()
      vi.mocked(Cart.findOne).mockImplementation(() => ({
        populate: vi.fn().mockResolvedValue(cart),
      }));
      vi.mocked(Product.findById).mockResolvedValue(product);
      const createdOrder = {
        _id: 'order-1',
        orderNumber: 'SP-20261207-0001',
        subtotal: 1600,
        shipping: 350,
        taxAmount: 256,
        total: 2206,
        items: [],
        save: vi.fn(),
      };
      createdOrder.populate = vi.fn().mockResolvedValue(createdOrder);
      vi.mocked(Order.create).mockResolvedValue(createdOrder);
      vi.mocked(Order.countDocuments).mockResolvedValue(0);
      vi.mocked(InventoryTransaction.create).mockResolvedValue({});

      const result = await createOrderFromCart({
        user: null,
        sessionId: 'guest-1',
        shippingAddress: {
          street: '123 Main St',
          city: 'Nairobi',
          county: 'Nairobi',
          country: 'Kenya',
        },
      });

      expect(result._id).toBe('order-1');
      expect(result.orderNumber).toBe('SP-20261207-0001');
      expect(result.subtotal).toBe(1600); // 800 * 2
      expect(result.shipping).toBe(350); // subtotal < 5000
      expect(result.taxAmount).toBe(Math.round(1600 * 0.16));
      expect(result.total).toBe(1600 + 350 + Math.round(1600 * 0.16));
      // Cart should be cleared
      expect(cart.items).toEqual([]);
      expect(cart.save).toHaveBeenCalled();
    });

    it('throws when cart is empty', async () => {
      vi.mocked(Cart.findOne).mockImplementation(() => ({
        populate: vi.fn().mockResolvedValue(null),
      }));

      await expect(
        createOrderFromCart({
          user: null,
          sessionId: 'guest-1',
          shippingAddress: {
            street: '123 Main St',
            city: 'Nairobi',
            county: 'Nairobi',
          },
        })
      ).rejects.toThrow('Cart is empty');
    });

    it('throws on insufficient stock', async () => {
      const product = mockProduct([
        { size: 'M', color: 'Red', stock: 2, price: 1000 },
      ]);
      const cart = {
        items: [mockCartItem(5, 1000)],
        _id: 'cart-1',
        save: vi.fn(),
        populate: vi.fn().mockReturnValue(this),
      };

      vi.mocked(Cart.findOne).mockImplementation(() => ({
        populate: vi.fn().mockResolvedValue(cart),
      }));
      vi.mocked(Product.findById).mockResolvedValue(product);

      await expect(
        createOrderFromCart({
          user: null,
          sessionId: 'guest-1',
          shippingAddress: {
            street: '123 Main St',
            city: 'Nairobi',
            county: 'Nairobi',
          },
        })
      ).rejects.toThrow('Insufficient stock');
    });
  });

  // ---------- cancelOrder ----------
  describe('cancelOrder', () => {
    it('throws on non-existent order', async () => {
      vi.mocked(Order.findById).mockResolvedValue(null);

      await expect(
        cancelOrder({ orderId: 'fake-id', userId: 'user-1' })
      ).rejects.toThrow('Order not found');
    });

    it('throws on paid order', async () => {
      vi.mocked(Order.findById).mockResolvedValue({
        _id: 'order-1',
        orderNumber: 'SP-0001',
        user: 'user-1',
        status: 'pending',
        payment: { status: 'completed' },
        items: [],
        save: vi.fn(),
      });

      await expect(
        cancelOrder({ orderId: 'order-1', userId: 'user-1' })
      ).rejects.toThrow('Cannot cancel a paid order');
    });

    it('throws when user is not the owner', async () => {
      vi.mocked(Order.findById).mockResolvedValue({
        _id: 'order-1',
        orderNumber: 'SP-0001',
        user: 'other-user',
        status: 'pending',
        payment: { status: 'pending' },
        items: [],
        save: vi.fn(),
      });

      await expect(
        cancelOrder({ orderId: 'order-1', userId: 'user-1' })
      ).rejects.toThrow('Not authorized');
    });
  });
});
