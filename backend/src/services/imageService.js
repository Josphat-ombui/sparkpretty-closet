/**
 * Image Service — Cloudinary-powered image optimization for Sparkpretty Closet.
 * Provides optimized URLs with automatic format selection, responsive sizing,
 * and lazy-loading placeholders. All functions are pure (no Express dependency).
 */
import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Default transformation for product images: auto format, quality, and consistent sizing
const DEFAULT_TRANSFORM = {
  fetch_format: 'auto',
  quality: 'auto:good',
  crop: 'fill',
  gravity: 'center',
};

/**
 * Generate an optimized Cloudinary URL for a given image.
 * @param {string} publicId - Cloudinary public ID or full URL
 * @param {object} options - width, height, crop, quality, format, etc.
 * @returns {string} Optimized HTTPS URL
 */
export const getOptimizedUrl = (publicId, options = {}) => {
  if (!publicId) return null;

  // If it's already a full Cloudinary URL, extract the public ID
  let src = publicId;
  if (publicId.includes('cloudinary.com')) {
    const match = publicId.match(/\/upload\/(?:v\d+\/)?(.+?)(\.\w+)?$/);
    if (match) src = match[1];
  }

  const transform = {
    ...DEFAULT_TRANSFORM,
    ...options,
  };

  return cloudinary.url(src, {
    transformation: transform,
    secure: true,
  });
};

/**
 * Generate multiple responsive widths for srcset.
 * @param {string} publicId - Cloudinary public ID or full URL
 * @param {number[]} widths - Array of widths in pixels
 * @param {number} height - Fixed height (optional, for aspect-ratio crops)
 * @returns {string[]} Array of optimized URLs
 */
export const getResponsiveUrls = (publicId, widths = [400, 800, 1200, 1600], height) => {
  return widths.map((w) =>
    getOptimizedUrl(publicId, { width: w, height, crop: height ? 'fill' : 'limit' })
  );
};

/**
 * Generate a blurred placeholder (LQIP - Low Quality Image Placeholder).
 * @param {string} publicId - Cloudinary public ID or full URL
 * @returns {string} Tiny blurred URL
 */
export const getPlaceholderUrl = (publicId) => {
  return getOptimizedUrl(publicId, {
    width: 40,
    height: 40,
    crop: 'fill',
    quality: 50,
    fetch_format: 'jpg',
    effect: 'blur:1000',
  });
};

/**
 * Upload an image buffer to Cloudinary with optimization.
 * @param {Buffer} buffer - Image buffer
 * @param {object} options - folder, public_id, tags, etc.
 * @returns {object} Cloudinary upload result
 */
export const uploadImage = async (buffer, options = {}) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder || 'sparkpretty',
        resource_type: 'image',
        public_id: options.publicId,
        tags: options.tags,
        transformation: [
          { quality: 'auto', fetch_format: 'auto' },
          options.width || options.height ? { crop: 'limit', width: options.width || 1600, height: options.height } : null,
        ].filter(Boolean),
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
};

/**
 * Delete an image from Cloudinary by public ID.
 * @param {string} publicId - Cloudinary public ID
 */
export const deleteImage = async (publicId) => {
  try {
    await cloudinary.uploader.destroy(publicId);
    return true;
  } catch (err) {
    console.error('[ImageService] Delete failed:', err.message);
    return false;
  }
};

/**
 * Generate a product image gallery with multiple optimized sizes.
 * @param {string[]} images - Array of image URLs or public IDs
 * @returns {object} { thumbnail, medium, large, placeholder } URLs per image
 */
export const buildProductGallery = (images) => {
  return images.map((img) => ({
    original: getOptimizedUrl(img, { width: 1200 }),
    medium: getOptimizedUrl(img, { width: 800 }),
    thumbnail: getOptimizedUrl(img, { width: 400 }),
    placeholder: getPlaceholderUrl(img),
  }));
};
