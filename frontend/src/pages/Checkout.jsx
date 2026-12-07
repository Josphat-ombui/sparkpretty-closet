import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User, MapPin, CreditCard, ChevronRight, Check, Phone, Mail, Truck } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useContent } from '../context/ContentContext';
import { api, formatPrice, normalizePhone } from '../lib/api';
import toast from 'react-hot-toast';

const steps = ['Shipping', 'Review', 'Payment', 'Success'];

export default function Checkout() {
  const [step, setStep] = useState(0);
  const { get, num } = useContent();
  const [shipping, setShipping] = useState({ street: '', city: '', county: '', zip: '', country: get('default_country', 'Kenya') });
  const [phone, setPhone] = useState('');
  const [discountCode, setDiscountCode] = useState('');
  const [orderId, setOrderId] = useState(null);
  const [orderNumber, setOrderNumber] = useState(null);
  const [loading, setLoading] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState(null);
  const { items, subtotal, discount, discountAmount, taxable, taxAmount, shipping: cartShipping, total, clearDiscount } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();

  const freeShipThreshold = num('free_shipping_threshold', 5000);
  const shippingFee = num('shipping_fee', 350);
  const shippingCost = subtotal >= freeShipThreshold ? 0 : shippingFee;

  // Prefill from user profile if logged in
  useEffect(() => {
    if (user && !shipping.street) {
      const defaultAddr = (user.addresses || []).find((a) => a.isDefault) || (user.addresses || [])[0];
      if (defaultAddr) {
        setShipping({
          street: defaultAddr.street || '',
          city: defaultAddr.city || '',
          county: defaultAddr.county || '',
          zip: defaultAddr.zip || '',
          country: defaultAddr.country || 'Kenya',
        });
      }
      if (!phone && user.phone) setPhone(user.phone);
    }
  }, [user]);

  const handleCreateOrder = async () => {
    if (!shipping.street || !shipping.city || !shipping.county) {
      toast.error('Please fill in shipping details');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/orders', {
        shippingAddress: shipping,
        discountCode: discountCode || undefined,
      });
      setOrderId(res.data._id);
      setOrderNumber(res.data.orderNumber || res.data._id);
      setStep(2);
      clearDiscount();
    } catch (err) {
      toast.error(err.message || 'Could not place order');
    } finally {
      setLoading(false);
    }
  };

  const handleMpesaPayment = async () => {
    if (!phone) {
      toast.error('Enter your M-Pesa phone number');
      return;
    }
    const normalized = normalizePhone(phone);
    setLoading(true);
    try {
      const res = await api.post('/payments/mpesa/init', {
        phone: normalized,
        orderId,
        amount: total,
      });
      const checkoutRequestId = res.data?.data?.checkoutRequestId || '';
      toast.success('Check your phone for the M-Pesa prompt');
      // Poll payment status
      startPaymentPolling(checkoutRequestId);
    } catch (err) {
      toast.error(err.message || 'Payment initiation failed');
    } finally {
      setLoading(false);
    }
  };

  const startPaymentPolling = async (checkoutRequestId) => {
    setStep(3);
    let attempts = 0;
    const maxAttempts = 30; // poll for ~2.5 minutes
    const interval = setInterval(async () => {
      attempts++;
      try {
        const res = await api.get(`/payments/mpesa/status/${checkoutRequestId}`);
        const status = res.data?.data?.status;
        setPaymentStatus(status);
        if (status === 'completed') {
          clearInterval(interval);
          toast.success('Payment confirmed! Redirecting...');
          setTimeout(() => navigate(`/order-success?orderId=${orderId}&number=${orderNumber}`), 1500);
        } else if (status === 'failed') {
          clearInterval(interval);
          toast.error('Payment failed. Please try again.');
          setStep(2);
        } else if (attempts >= maxAttempts) {
          clearInterval(interval);
          toast.warning('Payment is still processing. Check your order status later.');
          setStep(2);
        }
      } catch {
        // ignore polling errors
      }
    }, 5000);
  };

  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) return;
    const subtotalForPreview = subtotal;
    try {
      const res = await api.post('/orders/preview', {
        subtotal: subtotalForPreview,
        discountCode: discountCode.trim(),
      });
      // Cart context doesn't persist discount across pages, so store in localStorage for now
      // The backend applies discountCode on order creation
      toast.success(`Discount applied: -${formatPrice(res.data.discountAmount || 0)}`);
    } catch (err) {
      toast.error(err.message || 'Invalid discount code');
    }
  };

  return (
    <div className="section-padding">
      <div className="max-w-4xl mx-auto">
        {/* Progress Steps */}
        <div className="flex items-center justify-center mb-12">
          {steps.map((s, i) => (
            <div key={s} className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shadow-card transition-all ${
                i < step ? 'bg-primary text-white border-2 border-primary-dark' :
                i === step ? 'bg-primary-light text-primary-dark border-2 border-primary' :
                'bg-border text-text-muted border border-border'
              }`}>
                {i < step ? <Check size={16} /> : i + 1}
              </div>
              <span className={`text-sm font-medium ${i <= step ? 'text-text' : 'text-text-muted'}`}>
                {s}
              </span>
              {i < steps.length - 1 && (
                <div className={`w-16 h-0.5 mx-2 ${i < step ? 'bg-primary' : 'bg-border'}`} />
              )}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {/* Step 1: Shipping */}
          {step === 0 && (
            <motion.div key="shipping" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="card">
                <div className="p-6">
                  <h2 className="font-heading text-2xl font-bold mb-6 flex items-center gap-2"><MapPin size={24} /> Shipping Details</h2>
                  <p className="text-text-light text-sm mb-6">Deliver your order to:</p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Street Address *</label>
                      <input className="input-field" value={shipping.street} onChange={(e) => setShipping({ ...shipping, street: e.target.value })} placeholder="123 Fashion Lane" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">City *</label>
                        <input className="input-field" value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} placeholder="Nairobi" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">County *</label>
                        <input className="input-field" value={shipping.county} onChange={(e) => setShipping({ ...shipping, county: e.target.value })} placeholder="Nairobi" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">ZIP Code</label>
                        <input className="input-field" value={shipping.zip} onChange={(e) => setShipping({ ...shipping, zip: e.target.value })} placeholder="00100" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Country</label>
                        <input className="input-field" value={shipping.country} disabled />
                      </div>
                    </div>
                  </div>
                  <div className="mt-8 flex gap-3">
                    <button onClick={() => { if (!shipping.street || !shipping.city || !shipping.county) { toast.error('Fill required fields'); return; } setStep(1); }} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
                      Continue to Review <ChevronRight size={16} />
                    </button>
                    <Link to="/cart" className="btn-ghost flex-1 flex items-center justify-center gap-2">Back to Bag</Link>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 2: Review */}
          {step === 1 && (
            <motion.div key="review" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="grid lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2">
                  <div className="card">
                    <div className="p-6">
                      <h2 className="font-heading text-2xl font-bold mb-6 flex items-center gap-2"><User size={24} /> Review Order</h2>
                      <div className="mb-6">
                        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><MapPin size={16} className="w-4 h-4" /> Shipping To</h3>
                        <p className="text-text-light text-sm">{shipping.street}<br />{shipping.city}, {shipping.county} {shipping.zip}<br />{shipping.country}</p>
                        <button onClick={() => setStep(0)} className="text-primary-dark text-xs font-medium mt-2 hover:underline flex items-center gap-1">Edit <MapPin size={12} /></button>
                      </div>

                      {/* Discount code */}
                      <div className="mb-6 p-4 bg-primary/5 border border-border/50 rounded-lg">
                        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><Mail size={16} className="w-4 h-4 text-primary-dark" /> Discount Code</h3>
                        <div className="flex gap-2">
                          <input className="input-field flex-1" value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} placeholder="Enter code" />
                          <button onClick={handleApplyDiscount} disabled={loading} className="px-4 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary-dark transition-colors">Apply</button>
                        </div>
                        {discount && (
                          <p className="mt-2 text-xs text-success font-medium">- {formatPrice(discount.discountAmount)} applied</p>
                        )}
                      </div>

                      <h3 className="font-semibold text-sm mb-3">Items ({items.reduce((s, i) => s + i.quantity, 0)})</h3>
                      <div className="space-y-3 mb-6">
                        {items.map((item) => (
                          <div key={item._id} className="flex gap-3">
                            <div className="w-12 h-12 rounded-lg bg-border flex-shrink-0 flex items-center justify-center text-xs text-text-muted">
                              {item.color?.slice(0, 1)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium">{item.product?.name || 'Product'}</div>
                              <div className="text-xs text-text-light">{item.size} / {item.color}</div>
                              <div className="text-sm font-bold">{formatPrice(item.price)}</div>
                            </div>
                            <div className="text-sm font-medium">x{item.quantity}</div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-text-light">Subtotal</span>
                          <span>{formatPrice(subtotal)}</span>
                        </div>
                        {discountAmount > 0 && (
                          <div className="flex justify-between text-success font-medium">
                            <span className="text-text-light">Discount</span>
                            <span>- {formatPrice(discountAmount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-text-light">Shipping</span>
                          <span>{cartShipping === 0 ? 'Free' : formatPrice(shippingFee)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-text-light">Tax (16%)</span>
                          <span>{formatPrice(taxAmount)}</span>
                        </div>
                        <div className="border-t border-border pt-2 flex justify-between text-lg font-bold">
                          <span>Total</span>
                          <span className="text-text">{formatPrice(total)}</span>
                        </div>
                      </div>

                      <div className="mt-6 flex gap-3">
                        <button onClick={() => setStep(0)} disabled={loading} className="btn-outline flex-1">Back</button>
                        <button onClick={handleCreateOrder} disabled={loading || !items.length} className="btn-primary flex-1 flex items-center justify-center gap-2">
                          {loading ? 'Creating Order...' : 'Place Order'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-1">
                  <div className="card sticky top-24">
                    <div className="p-6">
                      <h2 className="font-heading text-xl font-bold mb-6">Order Summary</h2>
                      <div className="space-y-3 text-sm mb-6">
                        <div className="flex justify-between">
                          <span className="text-text-light">Subtotal</span>
                          <span>{formatPrice(subtotal)}</span>
                        </div>
                        {discountAmount > 0 && (
                          <div className="flex justify-between text-success font-medium">
                            <span className="text-text-light">Discount</span>
                            <span>- {formatPrice(discountAmount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-text-light">Shipping</span>
                          <span>{cartShipping === 0 ? 'Free' : formatPrice(shippingFee)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-text-light">Tax (16%)</span>
                          <span>{formatPrice(taxAmount)}</span>
                        </div>
                        <div className="border-t border-border pt-2 flex justify-between text-lg font-bold">
                          <span>Total</span>
                          <span className="text-text">{formatPrice(total)}</span>
                        </div>
                      </div>
                      <p className="text-xs text-text-light mb-6">{items.reduce((s, i) => s + i.quantity, 0)} item(s)</p>
                      <button onClick={handleCreateOrder} disabled={loading || !items.length} className="btn-primary w-full flex items-center justify-center gap-2 mb-4">
                        {loading ? 'Creating Order...' : 'Place Order'}
                      </button>
                      <div className="text-xs text-text-light text-center">
                        Secure checkout · M-Pesa accepted
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 3: Payment */}
          {step === 2 && (
            <motion.div key="payment" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="card max-w-md mx-auto text-center">
                <div className="p-8">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                    <CreditCard size={28} className="text-primary-dark" />
                  </div>
                  <h2 className="font-heading text-2xl font-bold mb-2">M-Pesa Payment</h2>
                  <p className="text-text-light mb-6">Enter your M-Pesa number to receive a payment prompt on your phone.</p>

                  <div className="mb-6">
                    <label className="block text-sm font-medium mb-1 text-left">Phone Number</label>
                    <input
                      type="tel"
                      className="input-field text-center text-lg tracking-wide"
                      placeholder="07XXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\s/g, ''))}
                    />
                    <p className="text-xs text-text-muted mt-1">Format: 07XXXXXXXX or 254XXXXXXXXX</p>
                  </div>

                  <div className="mb-8">
                    <span className="text-xs text-text-muted block mb-1">Order Total</span>
                    <span className="text-2xl font-bold text-text">{formatPrice(total)}</span>
                  </div>

                  <button onClick={handleMpesaPayment} disabled={loading || !phone} className="btn-primary w-full flex items-center justify-center gap-2 mb-4">
                    {loading ? 'Processing...' : 'Pay with M-Pesa'}
                  </button>
                  <button onClick={() => setStep(1)} className="text-primary-dark text-sm font-medium hover:underline">Back to Review</button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 4: Success / Polling */}
          {step === 3 && (
            <motion.div key="success" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card text-center py-20">
              <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-6">
                <Check size={32} className="text-success" />
              </div>
              <h2 className="font-heading text-2xl font-bold mb-2">{paymentStatus === 'completed' ? 'Payment Confirmed' : 'Processing Payment'}</h2>
              <p className="text-text-light mb-8">
                {paymentStatus === 'completed'
                  ? 'Your order has been placed successfully.'
                  : 'We are confirming your M-Pesa payment. Please check your phone and complete the prompt.'}
              </p>
              {orderNumber && (
                <div className="mb-8">
                  <span className="text-xs text-text-muted block">Order Number</span>
                  <span className="text-lg font-mono font-bold text-primary-dark">{orderNumber}</span>
                </div>
              )}
              <div className="flex flex-col gap-3">
                {paymentStatus === 'completed' ? (
                  <>
                    <Link to="/order-success" className="btn-primary w-full flex items-center justify-center gap-2">View Order</Link>
                    <Link to="/shop" className="btn-outline w-full flex items-center justify-center gap-2">Continue Shopping</Link>
                  </>
                ) : (
                  <button disabled className="btn-primary w-full flex items-center justify-center gap-2 opacity-60">Verifying Payment...</button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
