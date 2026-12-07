import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  SlidersHorizontal, X, ChevronDown, ChevronRight, Search,
  ShoppingBag, Heart, Star, Eye, Shield, Truck, RotateCcw, Sparkles, Zap,
  Package, Plus, Minus, Check, Clock,
} from 'lucide-react';
import { api, formatPrice } from '../lib/api';
import { useCart } from '../context/CartContext';
import { useContent } from '../context/ContentContext';
import SEO from '../components/SEO';
import ProductImg from '../components/ProductImg';
import QuickView from '../components/QuickView';
import toast from 'react-hot-toast';

const fadeUp = { hidden: { opacity: 0, y: 20 }, visible: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: i * 0.05, duration: 0.4 } }) };
const scaleIn = { hidden: { opacity: 0, scale: 0.9 }, visible: { opacity: 1, scale: 1 } };

const materials = [
  { name: 'Cotton', slug: 'cotton' },
  { name: 'Silk', slug: 'silk' },
  { name: 'Denim', slug: 'denim' },
  { name: 'Leather', slug: 'leather' },
  { name: 'Polyester', slug: 'polyester' },
  { name: 'Linen', slug: 'linen' },
  { name: 'Wool', slug: 'wool' },
  { name: 'Satin', slug: 'satin' },
];

const priceRanges = [
  { label: 'Under KSh 1,000', min: 0, max: 1000 },
  { label: 'KSh 1,000 - KSh 3,000', min: 1000, max: 3000 },
  { label: 'KSh 3,000 - KSh 5,000', min: 3000, max: 5000 },
  { label: 'KSh 5,000 - KSh 8,000', min: 5000, max: 8000 },
  { label: 'Over KSh 8,000', min: 8000, max: 80000 },
];

const sortOptions = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name', label: 'Name A-Z' },
];

const categoryIcons = {
  dresses: '👗',
  tops: '👚',
  bottoms: '👖',
  shoes: '👟',
  accessories: '👜',
};

export default function Shop() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { get } = useContent();
  const sizeFilterPrefs = get('shop_size_filters', null);
  const clothingSizes = Array.isArray(sizeFilterPrefs?.clothing) ? sizeFilterPrefs.clothing : ['XS', 'S', 'M', 'L', 'XL'];
  const shoeSizes = Array.isArray(sizeFilterPrefs?.shoes) ? sizeFilterPrefs.shoes : ['36', '37', '38', '39', '40', '41'];
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [quickView, setQuickView] = useState(null);
  const [wishlist, setWishlist] = useState([]);
  const [searchSuggestions, setSearchSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Per-product variant selection state (keyed by product._id)
  const [selectedVariant, setSelectedVariant] = useState({}); // productId -> { color, size, variantIndex }

  const category = searchParams.get('category') || '';
  const size = searchParams.get('size') || '';
  const sort = searchParams.get('sort') || 'newest';
  const search = searchParams.get('search') || '';
  const page = Number(searchParams.get('page') || 1);
  const color = searchParams.get('color') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const material = searchParams.get('material') || '';

  const [sliderMin, setSliderMin] = useState(minPrice ? Number(minPrice) : 0);
  const [sliderMax, setSliderMax] = useState(maxPrice ? Number(maxPrice) : 8000);

  useEffect(() => {
    api.get('/products/categories').then((r) => setCategories(r.data));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (size) params.set('size', size);
    if (sort) params.set('sort', sort);
    if (search) params.set('search', search);
    if (color) params.set('color', color);
    if (material) params.set('material', material);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    params.set('page', page);
    params.set('limit', '12');
    api.get(`/products?${params.toString()}`).then((r) => {
      setProducts(r.data.products);
      setTotal(r.data.total);
      setPages(r.data.pages);
    }).finally(() => setLoading(false));
  }, [category, size, sort, search, color, material, minPrice, maxPrice, page]);

  useEffect(() => {
    if (!minPrice && !maxPrice) { setSliderMin(0); setSliderMax(8000); }
  }, [minPrice, maxPrice]);

  const updateParam = useCallback((key, value) => {
    const params = new URLSearchParams(searchParams);
    if (value) { params.set(key, value); } else { params.delete(key); }
    if (key !== 'page') params.delete('page');
    setSearchParams(params);
  }, [searchParams, setSearchParams]);

  const clearAllFilters = () => {
    setSearchParams({});
    setSliderMin(0);
    setSliderMax(8000);
  };

  const handleSearch = (value) => {
    updateParam('search', value);
    setShowSuggestions(false);
  };

  const handleSearchInput = async (value) => {
    if (value.length < 2) { setSearchSuggestions([]); return; }
    try {
      const res = await api.get(`/products?search=${value}&limit=5`);
      setSearchSuggestions(res.data.products || []);
    } catch { setSearchSuggestions([]); }
  };

  const toggleWishlist = (id) => {
    setWishlist((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
    toast.success(wishlist.includes(id) ? 'Removed from wishlist' : 'Added to wishlist');
  };

  const openQuickView = (product) => setQuickView(product);

  // Get selected variant for a product
  const getSelectedVariant = (product) => {
    const saved = selectedVariant[product._id];
    if (saved) return saved;
    // Default: first variant
    const v = product.variants?.[0];
    return v ? { color: v.color, size: v.size, variantIndex: 0 } : null;
  };

  const getVariantBySelection = (product, color, size) => {
    return product.variants.find((v) => v.color === color && v.size === size) || product.variants?.[0];
  };

  const getBadge = (product) => {
    const v = product.variants?.[0] || {};
    const discount = v.salePrice ? Math.round(((v.price - v.salePrice) / v.price) * 100) : 0;
    if (discount >= 20) return { text: `-${discount}%`, style: 'bg-error text-white' };
    if (v.salePrice) return { text: 'Sale', style: 'bg-error text-white' };
    if (product.tags?.includes('new')) return { text: 'New', style: 'bg-success text-white' };
    if (product.tags?.includes('bestseller')) return { text: 'Best Seller', style: 'bg-primary text-white' };
    if (v.stock > 0 && v.stock <= 5) return { text: `Only ${v.stock} left`, style: 'bg-warning text-white' };
    return null;
  };

  const activeFiltersCount = [category, size, search, color, material, minPrice || maxPrice].filter(Boolean).length;

  const addToCartFromCard = async (product, variantIndex) => {
    const productVariants = product.variants;
    if (!productVariants || variantIndex >= productVariants.length) return;
    const variant = productVariants[variantIndex];
    if (variant.stock < 1) {
      toast.error('Out of stock');
      return;
    }
    try {
      const res = await api.post('/cart/add', { productId: product._id, variantIndex, quantity: 1 });
      toast.success(`${product.name} added to bag!`);
    } catch (err) {
      toast.error(err.message || 'Could not add to bag');
    }
  };

  return (
    <div>
      <SEO
        title={category ? categories.find((c) => c.slug === category)?.name || 'Shop' : 'Shop All'}
        description={get('shop_seo_description', "Browse our curated collection of women's fashion. Dresses, tops, shoes, and accessories with M-Pesa checkout.")}
        url="/shop"
      />

      {/* Search Bar */}
      <div className="bg-primary/30 border-b border-border sticky top-16 md:top-20 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="relative max-w-2xl mx-auto">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              placeholder="Search for dresses, shoes, bags..."
              defaultValue={search}
              onChange={(e) => handleSearchInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(e.target.value); }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-border bg-bg text-text placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              aria-label="Search products"
            />
            <AnimatePresence>
              {showSuggestions && searchSuggestions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="absolute top-full left-0 right-0 bg-white border border-border rounded-xl shadow-modal mt-2 overflow-hidden z-50"
                >
                  {searchSuggestions.map((p) => (
                    <Link
                      key={p._id}
                      to={`/product/${p.slug}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-bg transition-colors"
                    >
                      <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center text-primary/30 text-xs">
                        <Sparkles size={14} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{p.name}</p>
                        <p className="text-xs text-text-light">{formatPrice(p.variants?.[0]?.price || 0)}</p>
                      </div>
                    </Link>
                  ))}
                  <button
                    onClick={() => handleSearch(search)}
                    className="w-full text-center py-3 text-primary-dark text-sm font-semibold hover:bg-bg transition-colors border-t border-border"
                  >
                    View all results for "{search}"
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="section-padding">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <nav className="flex items-center gap-2 text-xs text-text-alpha uppercase tracking-wider mb-2" aria-label="Breadcrumb">
                <Link to="/" className="hover:text-black hover:underline">Home</Link>
                <ChevronRight size={12} />
                <span className="text-black">{category ? categories.find((c) => c.slug === category)?.name : 'All Products'}</span>
              </nav>
              <h1 className="stiletto-heading text-3xl md:text-4xl font-normal leading-tight">
                {category ? categories.find((c) => c.slug === category)?.name || 'Shop' : 'All Products'}
              </h1>
              <p className="text-text-alpha mt-1 text-sm">{total} products found</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setFiltersOpen(!filtersOpen)}
                className="md:hidden stiletto-btn-outline text-sm py-2 px-4 flex items-center gap-2"
              >
                <SlidersHorizontal size={16} /> Filters
                {activeFiltersCount > 0 && (
                  <span className="bg-black text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center">{activeFiltersCount}</span>
                )}
              </button>
              <div className="relative">
                <select
                  value={sort}
                  onChange={(e) => updateParam('sort', e.target.value)}
                  className="stiletto-sort-select w-full pr-10"
                  aria-label="Sort products"
                >
                  {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-alpha pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap gap-2 mb-6">
              {category && (
                <span className="inline-flex items-center gap-1.5 bg-black text-white text-xs font-medium px-3 py-1.5 rounded-full">
                  {categories.find((c) => c.slug === category)?.name}
                  <button onClick={() => updateParam('category', '')} className="hover:text-black"><X size={12} /></button>
                </span>
              )}
              {size && (
                <span className="inline-flex items-center gap-1.5 bg-black text-white text-xs font-medium px-3 py-1.5 rounded-full">
                  Size {size}
                  <button onClick={() => updateParam('size', '')} className="hover:text-black"><X size={12} /></button>
                </span>
              )}
              {color && (
                <span className="inline-flex items-center gap-1.5 bg-black text-white text-xs font-medium px-3 py-1.5 rounded-full">
                  {color}
                  <button onClick={() => updateParam('color', '')} className="hover:text-black"><X size={12} /></button>
                </span>
              )}
              {material && (
                <span className="inline-flex items-center gap-1.5 bg-black text-white text-xs font-medium px-3 py-1.5 rounded-full">
                  {materials.find((m) => m.slug === material)?.name}
                  <button onClick={() => updateParam('material', '')} className="hover:text-black"><X size={12} /></button>
                </span>
              )}
              {search && (
                <span className="inline-flex items-center gap-1.5 bg-black text-white text-xs font-medium px-3 py-1.5 rounded-full">
                  "{search}"
                  <button onClick={() => updateParam('search', '')} className="hover:text-black"><X size={12} /></button>
                </span>
              )}
              {(minPrice || maxPrice) && (
                <span className="inline-flex items-center gap-1.5 bg-black text-white text-xs font-medium px-3 py-1.5 rounded-full">
                  {minPrice && maxPrice ? `${formatPrice(minPrice)} - ${formatPrice(maxPrice)}` : minPrice ? `Over ${formatPrice(minPrice)}` : `Under ${formatPrice(maxPrice)}`}
                  <button onClick={() => { updateParam('minPrice', ''); updateParam('maxPrice', ''); }} className="hover:text-black"><X size={12} /></button>
                </span>
              )}
              <button onClick={clearAllFilters} className="text-xs text-text-alpha hover:text-black font-medium transition-colors">Clear all</button>
            </div>
          )}

          <div className="flex gap-8">
            {/* Sidebar Filters */}
            <aside className={`${filtersOpen ? 'block' : 'hidden'} md:block w-full md:w-72 flex-shrink-0`}>
              <div className="stiletto-filter-bar">
                <div className="stiletto-filter-bar-inner">
                  <button
                    onClick={() => setFiltersOpen(!filtersOpen)}
                    className="stiletto-filter-button flex items-center gap-2 md:px-4 md:py-2.5"
                  >
                    <SlidersHorizontal size={14} /> Filters
                    {activeFiltersCount > 0 && (
                      <span className="bg-white text-black text-[10px] w-4 h-4 rounded-full flex items-center justify-center ml-1">{activeFiltersCount}</span>
                    )}
                  </button>
                  <div className="relative flex-1">
                    <select
                      value={sort}
                      onChange={(e) => updateParam('sort', e.target.value)}
                      className="stiletto-sort-select w-full pr-10"
                      aria-label="Sort products"
                    >
                      {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-alpha pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className={`${filtersOpen ? 'block' : 'hidden'} md:block sticky top-24 space-y-8`}>
                {/* Categories */}
                <div>
                  <h3 className="font-semibold text-sm mb-4 flex items-center gap-2 text-text-alpha uppercase tracking-wider">
                    <Sparkles size={14} className="text-text-alpha" /> Categories
                  </h3>
                  <div className="space-y-1">
                    <button
                      onClick={() => updateParam('category', '')}
                      className={`w-full text-left py-2 px-3 rounded-lg text-sm transition-all ${!category ? 'bg-black text-white font-semibold border-black' : 'text-text-alpha hover:bg-[#f5f5f5] hover:text-black border-white hover:border-black/30'}`}
                    >
                      All Products
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.slug}
                        onClick={() => updateParam('category', cat.slug)}
                        className={`w-full text-left py-2 px-3 rounded-lg text-sm flex items-center gap-2 transition-all ${category === cat.slug ? 'bg-black text-white font-semibold border-black' : 'text-text-alpha hover:bg-[#f5f5f5] hover:text-black border-white hover:border-black/30'}`}
                      >
                        <span className="text-base">{categoryIcons[cat.slug] || '📦'}</span>
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sizes */}
                <div>
                  <h3 className="font-semibold text-sm mb-4 text-text-alpha uppercase tracking-wider">Size</h3>
                  <div className="flex flex-wrap gap-2">
                    {clothingSizes.map((s) => (
                      <button
                        key={s}
                        onClick={() => updateParam('size', size === s ? '' : s)}
                        className={`w-10 h-10 rounded-lg text-xs font-medium border transition-all flex items-center justify-center ${size === s ? 'bg-black text-white border-black' : 'border-white text-text-alpha hover:border-black/30 hover:text-black'}`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {shoeSizes.map((s) => (
                      <button
                        key={s}
                        onClick={() => updateParam('size', size === s ? '' : s)}
                        className={`w-10 h-10 rounded-lg text-xs font-medium border transition-all flex items-center justify-center ${size === s ? 'bg-black text-white border-black' : 'border-white text-text-alpha hover:border-black/30 hover:text-black'}`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Colors */}
                <div>
                  <h3 className="font-semibold text-sm mb-4 text-text-alpha uppercase tracking-wider">Color</h3>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Black', hex: '#000000' },
                      { name: 'White', hex: '#FFFFFF' },
                      { name: 'Rose Pink', hex: '#FFB6C1' },
                      { name: 'Navy', hex: '#1A237E' },
                      { name: 'Beige', hex: '#F5F5DC' },
                      { name: 'Red', hex: '#EF4444' },
                      { name: 'Blue', hex: '#1565C0' },
                      { name: 'Green', hex: '#10B981' },
                    ].map((c) => (
                      <button
                        key={c.name}
                        onClick={() => updateParam('color', color === c.name ? '' : c.name)}
                        className={`w-8 h-8 rounded-full border-2 transition-all ${color === c.name ? 'border-black scale-110 ring-2 ring-black/20' : 'border-white hover:border-black/30'}`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                        aria-label={`Color: ${c.name}`}
                      />
                    ))}
                  </div>
                </div>

                {/* Materials */}
                <div>
                  <h3 className="font-semibold text-sm mb-4 flex items-center gap-2 text-text-alpha uppercase tracking-wider">
                    <Package size={14} className="text-text-alpha" /> Material
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {materials.map((m) => (
                      <button
                        key={m.slug}
                        onClick={() => updateParam('material', material === m.slug ? '' : m.slug)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${material === m.slug ? 'bg-black text-white border-black' : 'border-white text-text-alpha hover:border-black/30 hover:text-black'}`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Price Range */}
                <div>
                  <h3 className="font-semibold text-sm mb-4 text-text-alpha uppercase tracking-wider">Price Range</h3>
                  <div className="px-1 mb-3">
                    <div className="flex justify-between text-xs text-text-alpha mb-2">
                      <span>{formatPrice(sliderMin)}</span>
                      <span>{formatPrice(sliderMax)}</span>
                    </div>
                    <div className="relative h-1 bg-white rounded-full">
                      <div
                        className="absolute h-1 bg-black rounded-full"
                        style={{ left: `${(sliderMin / 8000) * 100}%`, right: `${100 - (sliderMax / 8000) * 100}%` }}
                      />
                    </div>
                    <div className="relative -mt-1 h-6">
                      <input
                        type="range"
                        min="0"
                        max="8000"
                        step="100"
                        value={sliderMin}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (v <= sliderMax) setSliderMin(v);
                        }}
                        onMouseUp={() => { updateParam('minPrice', sliderMin); updateParam('maxPrice', sliderMax); }}
                        onTouchEnd={() => { updateParam('minPrice', sliderMin); updateParam('maxPrice', sliderMax); }}
                        className="absolute w-full appearance-none bg-transparent pointer-events-none"
                        style={{ '--slider': (sliderMin / 8000) * 100 + '%' }}
                        aria-label="Minimum price"
                      />
                      <input
                        type="range"
                        min="0"
                        max="8000"
                        step="100"
                        value={sliderMax}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (v >= sliderMin) setSliderMax(v);
                        }}
                        onMouseUp={() => { updateParam('minPrice', sliderMin); updateParam('maxPrice', sliderMax); }}
                        onTouchEnd={() => { updateParam('minPrice', sliderMin); updateParam('maxPrice', sliderMax); }}
                        className="absolute w-full appearance-none bg-transparent pointer-events-none"
                        style={{ '--slider': (sliderMax / 8000) * 100 + '%' }}
                        aria-label="Maximum price"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    {priceRanges.map((range) => {
                      const isActive = Number(minPrice) === range.min && Number(maxPrice) === range.max;
                      return (
                        <button
                          key={range.label}
                          onClick={() => {
                            if (isActive) { updateParam('minPrice', ''); updateParam('maxPrice', ''); setSliderMin(0); setSliderMax(8000); }
                            else { updateParam('minPrice', range.min); updateParam('maxPrice', range.max); setSliderMin(range.min); setSliderMax(range.max); }
                          }}
                          className={`w-full text-left py-2 px-3 rounded-lg text-sm transition-all ${isActive ? 'bg-black text-white font-semibold border-black' : 'text-text-alpha hover:bg-[#f5f5f5] hover:text-black border-white hover:border-black/30'}`}
                        >
                          {range.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Trust Signals */}
                <div className="bg-[#f5f5f5] rounded-card p-4 space-y-3 border border-white">
                  {[
                    { icon: <Truck size={16} />, text: get('trust_free_shipping_note', `Free shipping over KSh ${get('free_shipping_threshold', '5,000')}`) },
                    { icon: <Shield size={16} />, text: get('secure_payment_note', 'Secure M-Pesa checkout') },
                    { icon: <RotateCcw size={16} />, text: get('return_policy_full', '7-day easy returns') },
                  ].map((item) => (
                    <div key={item.text} className="flex items-center gap-2 text-xs text-text-alpha">
                      <span className="text-black">{item.icon}</span> {item.text}
                    </div>
                  ))}
                </div>
              </div>
            </aside>

            {/* Product Grid */}
            <div className="flex-1">
              {loading ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
                  {[...Array(8)].map((_, i) => (
                    <div key={i} className="stiletto-product-card p-0 overflow-hidden">
                      <div className="aspect-[3/4] stiletto-bg-meta skeleton" />
                      <div className="p-4 space-y-3">
                        <div className="skeleton h-3 w-1/3" />
                        <div className="skeleton h-4 w-3/4" />
                        <div className="skeleton h-3 w-1/2" />
                        <div className="skeleton h-4 w-1/3" />
                        <div className="skeleton h-10 w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="text-center py-24">
                  <div className="w-20 h-20 rounded-full bg-black/10 flex items-center justify-center mx-auto mb-6">
                    <Search size={32} className="text-black/30" />
                  </div>
                  <h2 className="font-heading text-2xl font-bold mb-3">No products found</h2>
                  <p className="text-text-alpha mb-6">Try adjusting your filters or search terms.</p>
                  <button onClick={clearAllFilters} className="stiletto-btn">Clear All Filters</button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
                    {products.map((product, i) => {
                      const variant = product.variants?.[0] || {};
                      const sel = getSelectedVariant(product);
                      const chosen = sel ? getVariantBySelection(product, sel.color, sel.size) : variant;
                      const price = chosen?.price || 0;
                      const salePrice = chosen?.salePrice;
                      const inStock = chosen?.stock > 0;
                      const badge = getBadge(product);
                      const isWished = wishlist.includes(product._id);
                      const productColors = [...new Set(product.variants.map((v) => v.color))];
                      const productSizes = [...new Set(product.variants.map((v) => v.size))];

                      return (
                        <motion.div
                          key={product._id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.03 }}
                          className="stiletto-product-card relative group"
                        >
                          <Link to={`/product/${product.slug}`} className="block">
                            <div className="stiletto-product-media relative aspect-[3/4] overflow-hidden">
                              <ProductImg
                                product={product}
                                variant={chosen}
                                eager
                                className="absolute inset-0 w-full h-full text-sm"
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
                                <span className={`stiletto-badge ${badge.style === 'bg-error text-white' ? 'stiletto-badge-sale' : badge.style === 'bg-success text-white' ? 'stiletto-badge-new' : badge.style === 'bg-secondary text-white' ? 'stiletto-badge-sold' : 'stiletto-badge'} z-20`}>
                                  {badge.text}
                                </span>
                              )}
                              {/* Quick View */}
                              <button
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); openQuickView(product); }}
                                className="absolute bottom-3 left-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300 z-20"
                              >
                                <Eye size={14} className="text-black" /> Quick View
                              </button>
                              {/* Add to Bag hover */}
                              {!inStock ? (
                                <button
                                  disabled
                                  className="absolute bottom-3 left-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300"
                                >
                                  <ShoppingBag size={14} />
                                </button>
                              ) : (
                                <button
                                  onClick={(e) => {
                                    e.preventDefault(); e.stopPropagation();
                                    const vIdx = product.variants.findIndex((v) => v.color === chosen.color && v.size === chosen.size);
                                    addToCartFromCard(product, vIdx);
                                  }}
                                  className="absolute bottom-3 left-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300 z-20"
                                  aria-label="Add to bag"
                                >
                                  <ShoppingBag size={14} className="text-black" />
                                </button>
                              )}
                              {/* Wishlist */}
                              <button
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleWishlist(product._id); }}
                                className="absolute top-3 right-3 w-9 h-9 bg-white/80 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 z-20"
                                aria-label={isWished ? 'Remove from wishlist' : 'Add to wishlist'}
                              >
                                <Heart size={14} className={isWished ? 'text-[#c51c26] fill-[#c51c26]' : 'text-text-alpha'} />
                              </button>
                            </div>
                          </Link>

                          {/* Variant Selector Overlay (color + size) */}
                          {product.variants.length > 1 && (
                            <div className="absolute top-3 left-3 right-3 z-10 bg-white/90 backdrop-blur-md p-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-wrap gap-2">
                              {productColors.map((c) => (
                                <button
                                  key={c}
                                  onClick={() => setSelectedVariant((prev) => ({ ...prev, [product._id]: { ...prev[product._id], color: c } }))}
                                  className={`w-7 h-7 rounded-full border-2 transition-all ${sel?.color === c ? 'border-black ring-2 ring-black/25 scale-110' : 'border-white hover:border-black/30'}`}
                                  style={{ backgroundColor: product.variants.find((v) => v.color === c)?.colorHex || '#ccc' }}
                                  title={c}
                                />
                              ))}
                            </div>
                          )}

                          <div className="stiletto-product-meta pt-4">
                            {product.category && (
                              <p className="stiletto-product-vendor">{product.category.name}</p>
                            )}
                            <Link to={`/product/${product.slug}`}>
                              <h3 className="stiletto-product-title">{product.name}</h3>
                            </Link>
                            {/* Rating */}
                            {product.avgRating > 0 ? (
                              <div className="flex justify-center items-center gap-1 mt-1.5">
                                {[...Array(5)].map((_, j) => (
                                  <Star key={j} size={11} className={j < Math.round(product.avgRating) ? 'text-[#c51c26] fill-[#c51c26]' : 'text-text-alpha'} />
                                ))}
                                <span className="text-xs text-text-alpha ml-0.5">{product.avgRating} ({product.reviewCount})</span>
                              </div>
                            ) : (
                              <div className="mt-1.5" />
                            )}
                            {/* Price */}
                            <div className="flex justify-center gap-2 mt-2">
                              <span className="stiletto-product-price">{formatPrice(salePrice || price)}</span>
                              {salePrice && <span className="text-text-alpha text-sm line-through">{formatPrice(price)}</span>}
                            </div>
                            {/* Stock / Variant selector for quick add */}
                            <div className="mt-3 flex items-center justify-center gap-2">
                              {!inStock ? (
                                <span className="text-xs text-error font-medium">Out of stock</span>
                              ) : (
                                <>
                                  <button
                                    onClick={() => {
                                      const vIdx = product.variants.findIndex((v) => v.color === chosen.color && v.size === chosen.size);
                                      addToCartFromCard(product, vIdx);
                                    }}
                                    className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-sm font-semibold hover:bg-primary-dark transition-colors flex items-center gap-1"
                                  >
                                    <ShoppingBag size={12} className="mr-1" /> Add
                                  </button>
                                  <Link to={`/product/${product.slug}`} className="text-xs text-primary-dark font-medium hover:underline">
                                    View details
                                  </Link>
                                </>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Pagination */}
                  {pages > 1 && (
                    <div className="flex justify-center items-center gap-2 mt-12">
                      <button
                        onClick={() => updateParam('page', String(Math.max(1, page - 1)))}
                        disabled={page <= 1}
                        className="w-10 h-10 rounded-lg border border-white text-xs font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center hover:border-black/30 hover:text-black"
                      >
                        <ChevronRight size={16} className="rotate-180" />
                      </button>
                      {[...Array(pages)].map((_, i) => (
                        <button
                          key={i}
                          onClick={() => updateParam('page', String(i + 1))}
                          className={`w-10 h-10 rounded-lg text-xs font-medium transition-all ${page === i + 1 ? 'bg-black text-white border-black' : 'bg-white border border-white text-text-alpha hover:border-black/30 hover:text-black'}`}
                        >
                          {i + 1}
                        </button>
                      ))}
                      <button
                        onClick={() => updateParam('page', String(Math.min(pages, page + 1)))}
                        disabled={page >= pages}
                        className="w-10 h-10 rounded-lg border border-white text-xs font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center hover:border-black/30 hover:text-black"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================
          QUICK VIEW MODAL
          ============================================ */}
      <QuickView product={quickView} onClose={() => setQuickView(null)} />
    </div>
  );
}
