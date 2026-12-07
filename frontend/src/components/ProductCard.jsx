import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { formatPrice } from '../lib/api';
import { useCart } from '../context/CartContext';
import ProductImg from './ProductImg';
import toast from 'react-hot-toast';

export default function ProductCard({ product }) {
  const { addItem } = useCart();
  const variant = product.variants?.[0] || {};
  const price = variant.price || 0;
  const salePrice = variant.salePrice;
  const inStock = variant.stock > 0;

  const handleAdd = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inStock) return toast.error('Out of stock');
    addItem(product._id, 0);
    toast.success(`${product.name} added to bag!`);
  };

  const badge = (() => {
    const v = variant;
    const discount = v.salePrice ? Math.round(((v.price - v.salePrice) / v.price) * 100) : 0;
    if (discount >= 20) return { text: `-${discount}%`, style: 'stiletto-badge-sale' };
    if (v.salePrice) return { text: 'Sale', style: 'stiletto-badge-sale' };
    if (product.tags?.includes('new')) return { text: 'New', style: 'stiletto-badge-new' };
    if (product.tags?.includes('bestseller')) return { text: 'Best Seller', style: 'stiletto-badge-sold' };
    if (v.stock > 0 && v.stock <= 5) return { text: `Only ${v.stock} left`, style: 'stiletto-badge' };
    return null;
  })();

  return (
    <Link to={`/product/${product.slug}`} className="group stiletto-product-card block">
      <div className="stiletto-product-media">
        <ProductImg
          product={product}
          variant={variant}
          eager
          className="absolute inset-0 w-full h-full"
          imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
        />
        <img
          src={product.variants?.[1]?.images?.[0] || product.variants?.[0]?.images?.[1] || variant.images?.[1] || ''}
          alt=""
          loading="lazy"
          decoding="async"
          className="stiletto-product-image-two"
          onError={() => {}}
        />
        {badge && (
          <span className={`stiletto-badge ${badge.style} z-20`}>{badge.text}</span>
        )}
        <button
          onClick={handleAdd}
          disabled={!inStock}
          className="stiletto-quick-view disabled:opacity-50"
        >
          Quick View
        </button>
      </div>
      <div className="stiletto-product-meta">
        {product.category && (
          <p className="stiletto-product-vendor">{product.category.name}</p>
        )}
        <h3 className="stiletto-product-title">{product.name}</h3>
        <div className="flex justify-center gap-2 mt-2">
          <span className="stiletto-product-price">{formatPrice(salePrice || price)}</span>
          {salePrice && <span className="text-text-alpha text-sm line-through">{formatPrice(price)}</span>}
        </div>
        {variant.color && (
          <div className="flex justify-center gap-1 mt-2">
            <span className="w-3 h-3 rounded-full border border-white" style={{ backgroundColor: variant.colorHex || '#ccc' }} title={variant.color} />
            <span className="text-xs text-text-alpha">{variant.color}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
