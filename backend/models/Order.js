import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  name: { type: String, required: true },
  size: { type: String, required: true },
  color: { type: String, required: true },
  variantIndex: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  price: { type: Number, required: true },
  total: { type: Number, required: true },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  sessionId: { type: String, index: true },
  orderNumber: { type: String, unique: true, index: true },
  items: [orderItemSchema],
  shippingAddress: {
    label: String,
    street: { type: String, required: true },
    city: { type: String, required: true },
    county: { type: String, required: true },
    zip: String,
    country: { type: String, default: 'Kenya' },
  },
  currency: { type: String, default: 'KES', uppercase: true },
  subtotal: { type: Number, required: true },
  discountCode: { type: String },
  discountAmount: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  shipping: { type: Number, default: 0 },
  total: { type: Number, required: true },
  payment: {
    method: { type: String, default: 'mpesa' },
    mpesaReceipt: String,
    checkoutRequestId: String,
    merchantRequestId: String,
    status: { type: String, enum: ['pending', 'completed', 'failed'], default: 'pending', index: true },
  },
  status: {
    type: String,
    enum: ['pending', 'paid', 'shipped', 'delivered', 'cancelled'],
    default: 'pending',
    index: true,
  },
  shippingMethod: { type: String, default: 'standard' },
  trackingNumber: { type: String },
  estimatedDelivery: { type: Date },
  notes: { type: String, trim: true },
  invoiceUrl: { type: String },
  receiptUrl: { type: String },
}, { timestamps: true });

// Indexes for common admin queries
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ 'payment.status': 1 });
orderSchema.index({ createdAt: -1 });

// Generate human-readable order number before save
orderSchema.pre('save', async function (next) {
  if (this.isNew && !this.orderNumber) {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const day = String(new Date().getDate()).padStart(2, '0');
    const count = await mongoose.model('Order').countDocuments({
      orderNumber: new RegExp(`^SP-${year}${month}${day}-`),
    });
    this.orderNumber = `SP-${year}${month}${day}-${String(count + 1).padStart(4, '0')}`;
  }
  next();
});

export default mongoose.model('Order', orderSchema);
