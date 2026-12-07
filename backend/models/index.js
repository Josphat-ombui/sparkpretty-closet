/**
 * Central model registry.
 * Importing this file registers all Mongoose models so they are available
 * via mongoose.model('ModelName') across the application.
 */
export { default as User } from './User.js';
export { default as Product } from './Product.js';
export { default as Category } from './Category.js';
export { default as Order } from './Order.js';
export { default as Cart } from './Cart.js';
export { default as Blog } from './Blog.js';
export { default as Setting } from './Setting.js';
export { default as Banner } from './Banner.js';
export { default as Subscriber } from './Subscriber.js';
export { default as ContactMessage } from './ContactMessage.js';
export { default as ContentVersion } from './ContentVersion.js';
export { default as Document } from './Document.js';
export { default as Media } from './Media.js';

// Enterprise models (new)
export { default as InventoryTransaction } from './InventoryTransaction.js';
export { default as DiscountCode } from './DiscountCode.js';
export { default as AuditLog } from './AuditLog.js';
