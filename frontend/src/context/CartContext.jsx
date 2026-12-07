import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, generateSessionId } from '../lib/api';
import toast from 'react-hot-toast';

const CartContext = createContext();

export const useCart = () => useContext(CartContext);

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [discount, setDiscount] = useState(null);

  const fetchCart = useCallback(async () => {
    try {
      generateSessionId();
      const res = await api.get('/cart');
      setItems(res.data?.items || []);
      setDiscount(null);
    } catch { /* ignore on mount */ }
  }, []);

  useEffect(() => { fetchCart(); }, [fetchCart]);

  const addItem = async (productId, variantIndex, quantity = 1) => {
    setLoading(true);
    try {
      const res = await api.post('/cart/add', { productId, variantIndex, quantity });
      // Optimistic: trust server response
      setItems(res.data.items || []);
      setDiscount(null);
      setIsOpen(true);
      toast.success('Added to bag');
    } catch (err) {
      toast.error(err.message || 'Could not add item to bag');
    } finally { setLoading(false); }
  };

  const updateItem = async (itemId, quantity) => {
    if (quantity < 1) {
      removeItem(itemId);
      return;
    }
    // Optimistic update
    setItems((prev) => prev.map((i) => i._id === itemId ? { ...i, quantity } : prev));
    try {
      const res = await api.put('/cart/update', { itemId, quantity });
      setItems(res.data.items || []);
      setDiscount(null);
    } catch (err) {
      toast.error(err.message || 'Could not update quantity');
      fetchCart(); // rollback
    }
  };

  const removeItem = async (itemId) => {
    // Optimistic removal
    const prev = items;
    setItems((items) => items.filter((i) => i._id !== itemId));
    try {
      await api.delete(`/cart/remove/${itemId}`);
      setDiscount(null);
    } catch (err) {
      setItems(prev); // rollback
      toast.error(err.message || 'Could not remove item');
    }
  };

  const applyDiscount = async (code) => {
    if (!items.length) return;
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    try {
      const res = await api.post('/orders/preview', { subtotal, discountCode: code });
      setDiscount({ code, ...res.data });
      toast.success('Discount applied');
    } catch (err) {
      setDiscount(null);
      toast.error(err.message || 'Invalid discount code');
    }
  };

  const clearDiscount = () => setDiscount(null);

  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const discountAmount = discount?.discountAmount || 0;
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxRate = 0.16; // matches backend
  const taxAmount = Math.round(taxable * taxRate);
  const shippingThreshold = 5000;
  const shippingFee = 350;
  const shipping = subtotal >= shippingThreshold ? 0 : shippingFee;
  const total = taxable + taxAmount + shipping;

  return (
    <CartContext.Provider value={{
      items,
      loading,
      isOpen,
      setIsOpen,
      count,
      subtotal,
      discount,
      discountAmount,
      taxable,
      taxAmount,
      shipping,
      total,
      addItem,
      updateItem,
      removeItem,
      applyDiscount,
      clearDiscount,
      fetchCart,
    }}>
      {children}
    </CartContext.Provider>
  );
};
