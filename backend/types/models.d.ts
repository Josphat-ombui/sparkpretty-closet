/**
 * Type declarations for Mongoose models (JavaScript).
 * Provides minimal types so TypeScript can import them without TS7016 errors.
 */
declare module '../models/Order.js' {
  import { Model, Document } from 'mongoose';
  export interface OrderDocument extends Document {
    orderNumber: string;
    user: any;
    sessionId: string;
    items: any[];
    shippingAddress: any;
    currency: string;
    subtotal: number;
    discountCode?: string;
    discountAmount: number;
    taxAmount: number;
    shipping: number;
    total: number;
    payment: any;
    status: string;
    shippingMethod: string;
    trackingNumber?: string;
    estimatedDelivery?: Date;
    notes?: string;
    invoiceUrl?: string;
    receiptUrl?: string;
    populate(path: string): OrderDocument;
    save(): Promise<OrderDocument>;
  }
  const Model: Model<OrderDocument>;
  export default Model;
}

declare module '../models/Product.js' {
  import { Model, Document } from 'mongoose';
  export interface ProductDocument extends Document {
    name: string;
    slug: string;
    description: string;
    active: boolean;
    featured: boolean;
    category: any;
    variants: any[];
    tags: string[];
    reviews: any[];
    relatedProductIds: any[];
    populate(path: string): ProductDocument;
    save(): Promise<ProductDocument>;
  }
  const Model: Model<ProductDocument>;
  export default Model;
}

declare module '../models/Cart.js' {
  import { Model, Document } from 'mongoose';
  export interface CartDocument extends Document {
    user: any;
    sessionId: string;
    items: any[];
    populate(path: string): CartDocument;
    save(): Promise<CartDocument>;
  }
  const Model: Model<CartDocument>;
  export default Model;
}

declare module '../models/DiscountCode.js' {
  import { Model, Document } from 'mongoose';
  export interface DiscountCodeDocument extends Document {
    code: string;
    type: string;
    value: number;
    minSpend: number;
    active: boolean;
    expiresAt?: Date;
    startsAt?: Date;
  }
  const Model: Model<DiscountCodeDocument>;
  export default Model;
}

declare module '../models/InventoryTransaction.js' {
  import { Model, Document } from 'mongoose';
  const Model: Model<any>;
  export default Model;
}
