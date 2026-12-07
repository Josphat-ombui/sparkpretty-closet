import mongoose from 'mongoose';

const inventoryTransactionSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  variantIndex: { type: Number, required: true },
  type: {
    type: String,
    enum: ['sale', 'restock', 'adjustment', 'return', 'reservation', 'release'],
    required: true,
    index: true,
  },
  quantity: { type: Number, required: true }, // positive for restock/return, negative for sale/adjustment
  previousStock: { type: Number, required: true },
  newStock: { type: Number, required: true },
  reason: { type: String, trim: true },
  reference: { type: mongoose.Schema.Types.ObjectId, refPath: 'referenceModel' },
  referenceModel: { type: String }, // 'Order', 'InventoryAdjustment', etc.
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  performedByName: { type: String },
}, { timestamps: true });

inventoryTransactionSchema.index({ product: 1, createdAt: -1 });
inventoryTransactionSchema.index({ type: 1, createdAt: -1 });

export default mongoose.model('InventoryTransaction', inventoryTransactionSchema);
