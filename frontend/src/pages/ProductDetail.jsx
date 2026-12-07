import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShoppingBag, Minus, Plus, ChevronRight, ChevronLeft, Star, Heart,
  Package, Truck, RotateCcw, Shield, MessageCircle, Share2, Check, X,
} from 'lucide-react';
import { api, formatPrice } from '../lib/api';
import { useCart } from '../context/CartContext';
import { useContent } from '../context/ContentContext';
import SEO from '../components/SEO';
import Reveal from '../components/Reveal';
import toast from 'react-hot-toast';

const fadeUp = { hidden: { opacity: 0, y: 20 }, visible: { delay: 0.1, duration: 0.5 } };

const placeholder = 'https://placehold.co/600x800/000000/FFFFFF?text=Sparkpretty';

export default function ProductDetail() {
  const { slug } = useParams();
  const { get } = useContent();
  const [product, setProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [wishlist, setWishlist] = useState(false);
  const [activeTab, setActiveTab] = useState('details');
  const [reviewForm, setReviewForm] = useState({ name: '', rating: 5, title: '', comment: '' });
  const [zooming, setZooming] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [failedImages, setFailedImages] = useState([]);
  const [lightbox, setLightbox] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const imgRef = useRef(null);
  const { addItem, loading: cartLoading } = useCart();

  useEffect(() => {
    setLoading(true);
    api.get(`/products/${slug}`).then((r) => setProduct(r.data)).finally(() => setLoading(false));
    window.scrollTo(0, 0);
    setFailedImages([]);
    setLightbox(false);
  }, [slug]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightbox(false);
      if (e.key === 'ArrowRight') nextLightbox(1);
      if (e.key === 'ArrowLeft') nextLightbox(-1);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [lightbox, lightboxIdx]);

  if (loading) return (
    <div className="section-padding max-w-7xl mx-auto">
      <div className="grid md:grid-cols-2 gap-8">
        <div className="aspect-square stiletto-bg-meta skeleton" />
        <div className="space-y-4"><div className="skeleton h-8 w-3/4" /><div className="skeleton h-4 w-1/2" /><div className="skeleton h-10 w-1/3" /><div className="skeleton h-12 w-full" /></div>
      </div>
    </div>
  );
  if (!product) return <div className="section-padding text-center text-text-light">Product not found</div>;

  const variant = product.variants[selectedVariant];
  const variantImages = (variant?.images || []).filter(Boolean).filter((img) => !img.startsWith('/'));
  const otherImages = [...new Set(product.variants.flatMap((v) => v.images || []).filter(Boolean).filter((img) => !img.startsWith('/')))].filter((img) => !variantImages.includes(img));
  const allImages = [...new Set([...variantImages, ...otherImages])];
  const fallbackImage = `https://placehold.co/600x800/${(variant?.colorHex || 'F8BBD0').replace('#', '')}/FFFFFF?text=${encodeURIComponent(product.name)}`;
  const allImagesWithFallback = allImages.length ? [...new Set([...allImages, fallbackImage])] : [fallbackImage];
  const uniqueColors = [...new Set(product.variants.map((v) => v.color))];
  const sizesForColor = product.variants.filter((v) => v.color === variant.color);

  const visibleImages = allImagesWithFallback.filter((img) => !failedImages.includes(img));
  const safeIndex = Math.min(selectedImage, Math.max(0, visibleImages.length - 1));
  const activeImage = visibleImages[safeIndex];

  const failImage = (src, idx) => {
    setFailedImages((prev) => [...prev, src]);
    const next = visibleImages.find((img) => img !== src && allImagesWithFallback.indexOf(img) > idx);
    setSelectedImage(next ? allImagesWithFallback.indexOf(next) : 0);
  };

  const openLightbox = (idx) => {
    setLightboxIdx(Math.min(idx, Math.max(0, visibleImages.length - 1)));
    setLightbox(true);
  };

  const nextLightbox = (dir) => {
    setLightboxIdx((prev) => (prev + dir + visibleImages.length) % visibleImages.length);
  };

  const handleAdd = () => {
    if (variant.stock < quantity) return toast.error('Not enough stock');
    addItem(product._id, selectedVariant, quantity);
    toast.success(`${product.name} added to bag!`);
  };

  const handleMouseMove = (e) => {
    if (!imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    setZoomPos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  const shareProduct = () => {
    if (navigator.share) navigator.share({ title: product.name, url: window.location.href });
    else navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied!');
  };

  return (
    <div>
      <SEO
        title={product.name}
        description={product.description?.slice(0, 160) || product.name}
        image={allImagesWithFallback[0]}
        url={`/product/${slug}`}
        type="product"
      />

      <div className="section-padding">
        <div className="max-w-7xl mx-auto">
          <nav className="flex items-center gap-2 text-xs text-text-alpha uppercase tracking-wider mb-8">
            <Link to="/" className="hover:text-black hover:underline">Home</Link>
            <ChevronRight size={14} />
            <Link to="/shop" className="hover:text-black hover:underline">Shop</Link>
            <ChevronRight size={14} />
            <span className="text-black">{product.name}</span>
          </nav>

          <div className="grid md:grid-cols-2 gap-8 lg:gap-12">
            {/* Image Gallery */}
            <motion.div initial="hidden" animate="visible" variants={fadeUp}>
              <div
                ref={imgRef}
                className="stiletto-product-media-container relative cursor-zoom-in"
                onMouseEnter={() => setZooming(true)}
                onMouseLeave={() => setZooming(false)}
                onMouseMove={handleMouseMove}
                onClick={() => activeImage && openLightbox(safeIndex)}
              >
                {activeImage || fallbackImage ? (
                  <img
                    src={activeImage || fallbackImage}
                    alt={product.name}
                    loading="eager"
                    decoding="async"
                    className="stiletto-product-lightbox-media transition-transform duration-200"
                    style={zooming ? { transform: `scale(1.5)`, transformOrigin: `${zoomPos.x}% ${zoomPos.y}%` } : {}}
                    onError={() => {
                      setSelectedImage(allImagesWithFallback.length - 1);
                    }}
                  />
                ) : (
                  <img
                    src={fallbackImage}
                    alt={product.name}
                    loading="eager"
                    decoding="async"
                    className="stiletto-product-lightbox-media transition-transform duration-200"
                    style={zooming ? { transform: `scale(1.5)`, transformOrigin: `${zoomPos.x}% ${zoomPos.y}%` } : {}}
                  />
                )}
                {zooming && (
                  <div className="absolute inset-0 border-2 border-black/20 rounded-card pointer-events-none" />
                )}
                {variant.salePrice > 0 && (
                  <span className="absolute top-3 left-3 text-xs font-bold px-2.5 py-1 rounded-full bg-[#c51c26] text-white shadow-card">
                    -{Math.round((1 - variant.salePrice / variant.price) * 100)}%
                  </span>
                )}
                {visibleImages.length > 1 && (
                  <span className="absolute top-3 right-3 text-xs font-semibold px-2 py-1 rounded-full bg-white/90 backdrop-blur-sm text-black">
                    {safeIndex + 1} / {visibleImages.length}
                  </span>
                )}
                {activeImage && (
                  <button
                    onClick={(e) => { e.stopPropagation(); activeImage && openLightbox(safeIndex); }}
                    className="absolute bottom-3 right-3 w-11 h-11 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-card hover:bg-white transition-colors"
                    aria-label="View full size"
                  >
                    <ChevronRight size={16} className="-rotate-45" />
                  </button>
                )}
              </div>

              {/* Thumbnails */}
              {visibleImages.length > 1 && (
                <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                  {allImagesWithFallback.map((img, i) => (
                    <button
                      key={`${img}-${i}`}
                      onClick={() => { setSelectedImage(i); setFailedImages(prev => prev.filter(f => f !== img)); }}
                      className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all ${
                        selectedImage === i ? 'border-black' : 'border-white hover:border-black/30'
                      } ${failedImages.includes(img) ? 'hidden' : ''}`}
                    >
                      <img
                        src={img}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                        onError={(e) => { failImage(img, i); e.currentTarget.src = fallbackImage; }}
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Image navigation arrows */}
              {visibleImages.length > 1 && (
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setSelectedImage((prev) => (prev === 0 ? allImagesWithFallback.length - 1 : prev - 1))}
                    className="p-2 rounded-lg border border-white hover:bg-[#f5f5f5] transition-all"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    onClick={() => setSelectedImage((prev) => (prev === allImagesWithFallback.length - 1 ? 0 : prev + 1))}
                    className="p-2 rounded-lg border border-white hover:bg-[#f5f5f5] transition-all"
                  >
                    <ChevronRight size={16} />
                  </button>
                  <span className="text-xs text-text-alpha self-center ml-2">{safeIndex + 1} / {visibleImages.length}</span>
                </div>
              )}
            </motion.div>

            {/* Product Info — sticky buy box on desktop */}
            <motion.div initial="hidden" animate="visible" variants={{ hidden: { opacity: 0, x: 20 }, visible: { opacity: 1, x: 0, transition: { delay: 0.15, duration: 0.5 } } }} className="flex flex-col lg:sticky lg:top-28 lg:self-start">
              <p className="text-xs text-text-alpha uppercase tracking-wider mb-2">
                {product.category?.name ? (
                  <Link to={`/shop?category=${product.category.slug}`} className="hover:text-black hover:underline">{product.category.name}</Link>
                ) : 'Sparkpretty'}
              </p>
              <div className="flex items-start justify-between gap-4 mb-2">
                <h1 className="stiletto-product-title-main"> {product.name}</h1>
                <div className="flex gap-2">
                  <button onClick={() => setWishlist(!wishlist)} className={`p-2 rounded-lg border transition-all ${wishlist ? 'bg-black text-white border-black' : 'border-white hover:border-black/30'}`}>
                    <Heart size={18} fill={wishlist ? 'currentColor' : 'none'} />
                  </button>
                  <button onClick={shareProduct} className="p-2 rounded-lg border border-white hover:border-black/30 transition-all">
                    <Share2 size={18} />
                  </button>
                </div>
              </div>

              {/* Rating */}
              {product.reviewCount > 0 && (
                <div className="flex items-center gap-2 mb-4">
                  <div className="flex">{[1, 2, 3, 4, 5].map((s) => <Star key={s} size={14} className={s <= Math.round(product.avgRating) ? 'fill-[#c51c26] text-[#c51c26]' : 'text-text-alpha'} />)}</div>
                  <span className="text-sm font-medium text-black">{product.avgRating}</span>
                  <span className="text-sm text-text-alpha">({product.reviewCount} reviews)</span>
                </div>
              )}

              <div className="flex items-center gap-3 mb-6">
                <span className="stiletto-product-price-main">{formatPrice(variant.salePrice || variant.price)}</span>
                {variant.salePrice && <span className="stiletto-product-price-compare">{formatPrice(variant.price)}</span>}
              </div>

              {/* Color Selector */}
              <div className="mb-6">
                <h3 className="text-xs font-semibold mb-3 uppercase tracking-wider text-text-alpha">Color: <span className="font-normal text-text-alpha">{variant.color}</span></h3>
                <div className="flex gap-2">
                  {uniqueColors.map((color) => {
                    const v = product.variants.find((vv) => vv.color === color);
                    const idx = product.variants.findIndex((vv) => vv.color === color);
                    return (
                      <button
                        key={color}
                        onClick={() => { setSelectedVariant(idx); setSelectedImage(0); }}
                        className={`stiletto-color-swatch ${variant.color === color ? 'selected' : ''}`}
                        style={{ backgroundColor: v.colorHex || '#ccc' }}
                        title={color}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Size Selector */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold mb-3 uppercase tracking-wider text-text-alpha">Size: <span className="font-normal text-text-alpha">{variant.size}</span></h3>
                  <Link to="/size-guide" className="text-xs text-black hover:underline">Size Guide</Link>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sizesForColor.map((v) => {
                    const idx = product.variants.findIndex((vv) => vv.size === v.size && vv.color === v.color);
                    return (
                      <button
                        key={v.size}
                        onClick={() => { setSelectedVariant(idx); setSelectedImage(0); }}
                        disabled={v.stock === 0}
                        className={`stiletto-size-button ${variant.size === v.size ? 'selected' : v.stock === 0 ? 'disabled' : ''}`}
                      >
                        {v.size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stock */}
              <div className="mb-4">
                {variant.stock > 10 ? (
                  <span className="text-sm text-[#478947] font-medium flex items-center gap-1"><Check size={14} /> In Stock</span>
                ) : variant.stock > 0 ? (
                  <span className="text-sm text-[#F59E0B] font-medium">Only {variant.stock} left</span>
                ) : (
                  <span className="text-sm text-[#D02F2E] font-medium">Out of Stock</span>
                )}
              </div>

              {/* Quantity + Add to Cart */}
              <div className="flex items-center gap-4 mb-6">
                <div className="flex items-center border border-white rounded-lg">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="p-3 hover:text-black transition-colors"><Minus size={16} /></button>
                  <span className="w-12 text-center font-medium text-black">{quantity}</span>
                  <button onClick={() => setQuantity(quantity + 1)} className="p-3 hover:text-black transition-colors"><Plus size={16} /></button>
                </div>
                <button onClick={handleAdd} disabled={variant.stock === 0 || cartLoading} className="stiletto-add-to-bag disabled:opacity-50">
                  <ShoppingBag size={18} /> {variant.stock === 0 ? 'Out of Stock' : 'Add to Bag'}
                </button>
              </div>

              {/* Trust Signals */}
              <div className="stiletto-trust-signals mb-6">
                {[
                  { icon: <Truck size={16} />, text: get('trust_free_shipping_short', 'Free shipping 5K+') },
                  { icon: <RotateCcw size={16} />, text: get('return_policy', '7-day returns') },
                  { icon: <Shield size={16} />, text: get('secure_payment_short', 'Secure pay') },
                ].map((item) => (
                  <div key={item.text} className="stiletto-trust-item">
                    <span className="text-black">{item.icon}</span>
                    {item.text}
                  </div>
                ))}
              </div>

              {/* WhatsApp CTA */}
              <a href={`https://wa.me/${get('contact_whatsapp', '254729366991')}?text=Hi, I'm interested in ${product.name}`} target="_blank" rel="noopener noreferrer" className="stiletto-whatsapp-cta mb-6">
                <MessageCircle size={16} /> {get('whatsapp_cta', 'Ask about this item')}
              </a>

              {/* Description */}
              {product.description && (
                <div className="border-t border-white pt-4">
                  <h3 className="stiletto-heading font-semibold mb-2 text-xs uppercase tracking-wider text-text-alpha">Description</h3>
                  <p className="text-text text-sm leading-relaxed">{product.description}</p>
                </div>
              )}
              {variant.sku && (
                <p className="text-xs text-text-alpha mt-3 flex items-center gap-1"><Package size={12} /> SKU: {variant.sku}</p>
              )}
            </motion.div>
          </div>

          {/* Tabs: Details / Reviews */}
          <div className="mt-16">
            <div className="flex gap-6 border-b border-white mb-8">
              {['details', 'reviews'].map((tab) => (
                <button key={tab} onClick={() => setActiveTab(tab)} className={`pb-3 text-sm font-semibold border-b-2 transition-all capitalize ${activeTab === tab ? 'border-black text-black' : 'border-transparent text-text-alpha hover:text-black'}`}>
                  {tab === 'reviews' ? `Reviews (${product.reviewCount || 0})` : 'Product Details'}
                </button>
              ))}
            </div>

            {activeTab === 'details' && (
              <div className="max-w-2xl">
                <div className="prose text-text text-sm leading-relaxed whitespace-pre-line">
                  {product.details || product.description || 'No additional details available.'}
                </div>
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="max-w-2xl">
                {product.reviews?.length > 0 ? (
                  <div className="space-y-4 mb-8">
                    {product.reviews.map((r, i) => (
                      <div key={i} className="bg-white border border-white p-5">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="w-8 h-8 rounded-full bg-black/10 flex items-center justify-center text-black text-sm font-bold">{(r.name || 'A')[0]}</div>
                          <div>
                            <p className="font-medium text-sm text-black">{r.name}</p>
                            <div className="flex">{[1, 2, 3, 4, 5].map((s) => <Star key={s} size={12} className={s <= r.rating ? 'fill-[#c51c26] text-[#c51c26]' : 'text-text-alpha'} />)}</div>
                          </div>
                        </div>
                        {r.title && <p className="font-semibold text-sm mb-1">{r.title}</p>}
                        {r.comment && <p className="text-text-alpha text-sm">{r.comment}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-text-alpha text-sm mb-8">No reviews yet. Be the first to share your thoughts!</p>
                )}

                <div className="bg-white border border-white p-6">
                  <h3 className="stiletto-heading font-bold text-lg mb-4">Write a Review</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-alpha" htmlFor="review-name">Name</label>
                      <input id="review-name" className="input-field" value={reviewForm.name} onChange={(e) => setReviewForm({ ...reviewForm, name: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-2 uppercase tracking-wider text-text-alpha">Rating</label>
                      <div className="flex gap-1">{[1, 2, 3, 4, 5].map((s) => <button key={s} onClick={() => setReviewForm({ ...reviewForm, rating: s })}><Star size={20} className={s <= reviewForm.rating ? 'fill-[#c51c26] text-[#c51c26]' : 'text-text-alpha hover:text-[#c51c26] transition-colors'} /></button>)}</div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-alpha" htmlFor="review-title">Title</label>
                      <input id="review-title" className="input-field" value={reviewForm.title} onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })} placeholder="Optional" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-alpha" htmlFor="review-comment">Your review</label>
                      <textarea id="review-comment" rows={4} className="input-field resize-none" value={reviewForm.comment} onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })} placeholder="What did you think of this item?" />
                    </div>
                    <button
                      onClick={async () => {
                        if (!reviewForm.name || !reviewForm.comment) return toast.error('Name and review are required');
                        try {
                          const res = await api.post(`/products/${product._id}/reviews`, reviewForm);
                          setProduct((prev) => ({ ...prev, reviews: [...(prev.reviews || []), res.data], reviewCount: (prev.reviewCount || 0) + 1 }));
                          setReviewForm({ name: '', rating: 5, title: '', comment: '' });
                          toast.success('Review submitted!');
                        } catch { toast.error('Failed to submit review'); }
                      }}
                      className="stiletto-btn px-6"
                    >
                      Submit Review
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Cross-Selling: Complete the Look */}
          {product.related?.length > 0 && (
            <div className="mt-16">
              <Reveal>
                <div className="flex items-end justify-between mb-8">
                  <div>
                    <h2 className="stiletto-heading text-2xl md:text-3xl font-normal">Complete the Look</h2>
                    <p className="text-text-alpha mt-1 text-sm">Pairs beautifully with this item</p>
                  </div>
                  <Link to="/shop" className="inline-flex items-center gap-1 text-xs font-medium text-text-alpha hover:text-black transition-colors">
                    View all <span aria-hidden>→</span>
                  </Link>
                </div>
              </Reveal>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                {product.related.map((rel, i) => (
                  <Reveal key={rel._id} delay={i * 60}>
                    <Link to={`/product/${rel.slug}`} className="group stiletto-product-card">
                      <div className="stiletto-product-media">
                        <div className="img-zoom">
                          <img
                            src={rel.coverImage || placeholder}
                            alt={rel.name}
                            loading="lazy"
                            decoding="async"
                            className="stiletto-product-lightbox-media"
                            onError={(e) => { e.currentTarget.src = placeholder; }}
                          />
                        </div>
                        <img
                          src={rel.coverImage || placeholder}
                          alt={rel.name}
                          loading="lazy"
                          decoding="async"
                          className="stiletto-product-image-two"
                          onError={(e) => { e.currentTarget.src = placeholder; }}
                        />
                      </div>
                      <span className={`stiletto-badge ${rel.tags?.[0]?.toLowerCase()?.includes('sale') ? 'stiletto-badge-sale' : rel.tags?.[0]?.toLowerCase()?.includes('new') ? 'stiletto-badge-new' : ''}`}>
                        {rel.tags?.[0]}
                      </span>
                      <button
                        onClick={(e) => { e.stopPropagation(); }}
                        className="stiletto-quick-view"
                        data-product-url={`/products/${rel.slug}`}
                        title="Quick View"
                      >
                        Quick View
                      </button>
                      <div className="stiletto-product-meta">
                        {rel.category && <p className="stiletto-product-vendor">{rel.category.name}</p>}
                        <h3 className="stiletto-product-title">{rel.name}</h3>
                        <div className="flex justify-center gap-2 mt-2">
                          <span className="stiletto-product-price">{formatPrice(rel.minPrice)}</span>
                          {rel.maxPrice > rel.minPrice && <span className="text-text-alpha text-sm line-through">– {formatPrice(rel.maxPrice)}</span>}
                        </div>
                      </div>
                    </Link>
                  </Reveal>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightbox && visibleImages.length > 0 && (
        <div
          className="fixed inset-0 z-[100] bg-black/95 flex flex-col"
          onClick={() => setLightbox(false)}
          role="dialog"
          aria-label="Product image viewer"
        >
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <span className="text-sm text-white/70">{product.name}</span>
            <button
              onClick={() => setLightbox(false)}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Close viewer"
            >
              <X size={22} />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center px-4 overflow-hidden">
            <img
              src={visibleImages[lightboxIdx]}
              alt={product.name}
              loading="eager"
              decoding="async"
              className="max-h-full max-w-full object-contain select-none"
              draggable={false}
            />
          </div>
          <div className="flex items-center justify-center gap-4 py-4">
            <button
              onClick={(e) => { e.stopPropagation(); nextLightbox(-1); }}
              className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              aria-label="Previous image"
            >
              <ChevronLeft size={20} />
            </button>
            <span className="text-white/80 text-sm font-medium w-20 text-center">{lightboxIdx + 1} / {visibleImages.length}</span>
            <button
              onClick={(e) => { e.stopPropagation(); nextLightbox(1); }}
              className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              aria-label="Next image"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
