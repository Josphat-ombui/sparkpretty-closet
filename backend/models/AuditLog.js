import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true, index: true }, // e.g. 'product.create', 'order.status.update'
  entity: { type: String, required: true, trim: true }, // e.g. 'Product', 'Order', 'Setting'
  entityId: { type: mongoose.Schema.Types.ObjectId, index: true },
  previousValue: { type: mongoose.Schema.Types.Mixed },
  newValue: { type: mongoose.Schema.Types.Mixed },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  performedByName: { type: String },
  ip: { type: String },
  userAgent: { type: String },
  requestId: { type: String },
}, { timestamps: true });

auditLogSchema.index({ entity: 1, entityId: 1 });
auditLogSchema.index({ createdAt: -1 });

export default mongoose.model('AuditLog', auditLogSchema);
