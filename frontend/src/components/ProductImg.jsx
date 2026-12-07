import { useMemo, useState } from 'react';

export default function ProductImg({
  product,
  variant,
  className = '',
  alt,
  eager = false,
  imgClassName,
  ...rest
}) {
  const productName = product?.name || 'Product';
  const colorHex = variant?.colorHex || 'F8BBD0';
  const fallbackSrc = `https://placehold.co/600x800/${colorHex.replace('#', '')}/FFFFFF?text=${encodeURIComponent(productName)}`;

  // Collect all available image URLs, filtering out relative/broken paths
  const list = useMemo(() => {
    const own = variant?.images?.length ? variant.images : null;
    const pool = (own || (product?.variants || []).flatMap((v) => v.images || [])).filter(Boolean);
    const unique = [...new Set(pool)];
    // Always include fallback at the end so there's always at least one image
    return [...unique.filter((u) => u && !u.startsWith('/')), fallbackSrc];
  }, [variant, product, fallbackSrc]);

  const [idx, setIdx] = useState(0);
  const src = list[idx] || fallbackSrc;

  return (
    <img
      {...rest}
      src={src}
      alt={alt || productName}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={imgClassName || className}
      onError={() => {
        if (idx < list.length - 1) setIdx(idx + 1);
      }}
    />
  );
}
