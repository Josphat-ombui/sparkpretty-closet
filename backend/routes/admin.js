import { Router } from 'express';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import Blog from '../models/Blog.js';
import Subscriber from '../models/Subscriber.js';
import ContactMessage from '../models/ContactMessage.js';
import Setting from '../models/Setting.js';
import Banner from '../models/Banner.js';
import ContentVersion from '../models/ContentVersion.js';
import Document from '../models/Document.js';
import DiscountCode from '../models/DiscountCode.js';
import InventoryTransaction from '../models/InventoryTransaction.js';
import AuditLog from '../models/AuditLog.js';
import { auth, adminOnly, editorOrAdmin } from '../middleware/auth.js';
import { parsePagination } from '../utils/pagination.js';
import { validate, discountCodeSchema, idParamSchema } from '../utils/validators.ts';
import CONTENT_REGISTRY, { sectionsFromRegistry, SECTION_LABELS } from '../data/content-registry.js';
import { clearSiteCache } from '../utils/site-cache.js';
import adminProductsRouter from './adminProducts.js';

const router = Router();

// Every admin route requires a valid token; content routes additionally allow
// the `editor` role (editorOrAdmin), everything else stays admin-only.
router.use(auth);

const asyncHandler = (fn) => (req, res) => {
  fn(req, res).catch((err) => res.status(500).json({ success: false, message: err.message }));
};

// ============================================================
// Dashboard
// ============================================================
router.get('/stats', adminOnly, asyncHandler(async (req, res) => {
  const [totalProducts, totalOrders, totalUsers, totalBlogs, totalSubscribers, unreadContacts, totalRevenue, todayOrders, lowStock] = await Promise.all([
    Product.countDocuments(),
    Order.countDocuments(),
    User.countDocuments(),
    Blog.countDocuments(),
    Subscriber.countDocuments(),
    ContactMessage.countDocuments({ read: false }),
    Order.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    Order.countDocuments({ createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) } }),
    Product.countDocuments({ 'variants.stock': { $lte: 5 } }),
  ]);
  res.json({
    success: true,
    data: {
      totalProducts, totalOrders, totalUsers, totalBlogs, totalSubscribers, unreadContacts,
      revenue: totalRevenue[0]?.total || 0, todayOrders, lowStock,
    },
  });
}));

// Sales analytics for charts (last N days)
router.get('/analytics/sales', adminOnly, asyncHandler(async (req, res) => {
  const days = Math.min(90, Math.max(7, parseInt(req.query.days, 10) || 30));
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  since.setHours(0, 0, 0, 0);

  const pipeline = [
    { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelled' } } },
    { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        revenue: { $sum: '$total' },
        orders: { $sum: 1 },
      } },
    { $sort: { _id: 1 } },
  ];
  const rows = await Order.aggregate(pipeline);

  const totals = await Order.aggregate([
    { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelled' } } },
    { $group: { _id: null, revenue: { $sum: '$total' }, orders: { $sum: 1 } } },
  ]);

  // Fill missing days with zero
  const byDate = {};
  rows.forEach((r) => { byDate[r._id] = r; });
  const labels = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    labels.push({ date: key, revenue: byDate[key]?.revenue || 0, orders: byDate[key]?.orders || 0 });
  }

  res.json({
    success: true,
    data: {
      series: labels,
      totalRevenue: totals[0]?.revenue || 0,
      totalOrders: totals[0]?.orders || 0,
    },
  });
}));

// Top products by quantity sold
router.get('/analytics/top-products', adminOnly, asyncHandler(async (req, res) => {
  const rows = await Order.aggregate([
    { $match: { status: { $ne: 'cancelled' } } },
    { $unwind: '$items' },
    { $group: { _id: '$items.name', quantity: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } } } },
    { $sort: { quantity: -1 } },
    { $limit: 8 },
  ]);
  res.json({ success: true, data: rows });
}));

// Orders by status
router.get('/analytics/orders', adminOnly, asyncHandler(async (req, res) => {
  const rows = await Order.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  res.json({ success: true, data: rows });
}));

// ============================================================
// Users
// ============================================================
router.get('/users', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const search = (req.query.search || '').toString().trim();
  const role = (req.query.role || '').toString().trim();
  const filter = {};
  if (search) filter.$or = [{ name: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }, { phone: new RegExp(search, 'i') }];
  if (role) filter.role = role;

  const [items, total] = await Promise.all([
    User.find(filter).sort('-createdAt').skip(skip).limit(limit).select('-password'),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.get('/users/:id', adminOnly, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  res.json({ success: true, data: user });
}));

router.post('/users', adminOnly, asyncHandler(async (req, res) => {
  const { name, email, phone, role, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
  }
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) return res.status(400).json({ success: false, message: 'Email already in use' });
  const user = await User.create({ name, email, phone, role: role || 'customer', password });
  res.status(201).json({ success: true, data: { _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
}));

router.put('/users/:id', adminOnly, asyncHandler(async (req, res) => {
  const { name, email, phone, role, password, addresses } = req.body;
  const update = {};
  if (name !== undefined) update.name = name;
  if (email !== undefined) update.email = email;
  if (phone !== undefined) update.phone = phone;
  if (role !== undefined && ['customer', 'editor', 'admin'].includes(role)) update.role = role;
  if (addresses !== undefined) update.addresses = addresses;
  const user = await User.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).select('-password');
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  if (password) {
    user.password = password;
    await user.save();
  }
  res.json({ success: true, data: user });
}));

router.delete('/users/:id', adminOnly, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  if (user._id.toString() === req.user._id.toString()) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
  }
  await User.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Products (enterprise catalog API — see adminProducts.js)
// ============================================================
router.use('/products', adminProductsRouter);

// ============================================================
// Categories
// ============================================================
router.get('/categories', adminOnly, asyncHandler(async (req, res) => {
  const categories = await Category.find().sort({ order: 1, name: 1 });
  const withCounts = await Promise.all(categories.map(async (c) => ({
    ...c.toObject(),
    productCount: await Product.countDocuments({ category: c._id }),
  })));
  res.json({ success: true, data: withCounts });
}));

router.get('/categories/:id', adminOnly, asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
  res.json({ success: true, data: category });
}));

router.post('/categories', adminOnly, asyncHandler(async (req, res) => {
  const category = await Category.create(req.body);
  res.status(201).json({ success: true, data: category });
}));

router.put('/categories/:id', adminOnly, asyncHandler(async (req, res) => {
  if (req.body.slug) delete req.body.slug;
  const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
  res.json({ success: true, data: category });
}));

router.delete('/categories/:id', adminOnly, asyncHandler(async (req, res) => {
  const count = await Product.countDocuments({ category: req.params.id });
  if (count > 0) {
    return res.status(400).json({ success: false, message: `Cannot delete: ${count} product(s) belong to this category` });
  }
  await Category.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Orders
// ============================================================
router.get('/orders', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const status = (req.query.status || '').toString().trim();
  const search = (req.query.search || '').toString().trim();
  const filter = {};
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { 'payment.mpesaReceipt': new RegExp(search, 'i') },
      { _id: /^[0-9a-fA-F]{24}$/.test(search) ? search : null },
    ].filter(Boolean);
  }

  const [items, total] = await Promise.all([
    Order.find(filter).populate('user', 'name email phone').sort('-createdAt').skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.get('/orders/:id', adminOnly, asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'name email phone');
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  res.json({ success: true, data: order });
}));

router.post('/orders', adminOnly, asyncHandler(async (req, res) => {
  const order = await Order.create(req.body);
  res.status(201).json({ success: true, data: order });
}));

router.put('/orders/:id/status', adminOnly, asyncHandler(async (req, res) => {
  const allowed = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(req.body.status)) {
    return res.status(400).json({ success: false, message: 'Invalid status' });
  }
  const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  res.json({ success: true, data: order });
}));

router.delete('/orders/:id', adminOnly, asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
  if (order.status === 'paid') {
    return res.status(400).json({ success: false, message: 'Cannot delete a paid order' });
  }
  await Order.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Blog
// ============================================================
router.get('/blog', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const search = (req.query.search || '').toString().trim();
  const filter = {};
  if (search) filter.$or = [{ title: new RegExp(search, 'i') }, { author: new RegExp(search, 'i') }, { tags: new RegExp(search, 'i') }];
  const [items, total] = await Promise.all([
    Blog.find(filter).sort('-createdAt').skip(skip).limit(limit),
    Blog.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.get('/blog/:id', adminOnly, asyncHandler(async (req, res) => {
  const post = await Blog.findById(req.params.id);
  if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
  res.json({ success: true, data: post });
}));

router.post('/blog', adminOnly, asyncHandler(async (req, res) => {
  const post = await Blog.create(req.body);
  res.status(201).json({ success: true, data: post });
}));

router.put('/blog/:id', adminOnly, asyncHandler(async (req, res) => {
  if (req.body.slug) delete req.body.slug;
  const post = await Blog.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
  res.json({ success: true, data: post });
}));

router.delete('/blog/:id', adminOnly, asyncHandler(async (req, res) => {
  await Blog.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Subscribers
// ============================================================
router.get('/subscribers', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const search = (req.query.search || '').toString().trim();
  const active = (req.query.active || '').toString().trim();
  const filter = {};
  if (search) filter.email = new RegExp(search, 'i');
  if (active === 'true' || active === 'false') filter.active = active === 'true';
  const [items, total] = await Promise.all([
    Subscriber.find(filter).sort('-createdAt').skip(skip).limit(limit),
    Subscriber.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.delete('/subscribers/:id', adminOnly, asyncHandler(async (req, res) => {
  await Subscriber.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Contact messages
// ============================================================
router.get('/contacts', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const read = (req.query.read || '').toString().trim();
  const filter = {};
  if (read === 'true' || read === 'false') filter.read = read === 'true';
  const [items, total] = await Promise.all([
    ContactMessage.find(filter).sort('-createdAt').skip(skip).limit(limit),
    ContactMessage.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.get('/contacts/:id', adminOnly, asyncHandler(async (req, res) => {
  const message = await ContactMessage.findById(req.params.id);
  if (!message) return res.status(404).json({ success: false, message: 'Message not found' });
  res.json({ success: true, data: message });
}));

router.put('/contacts/:id', adminOnly, asyncHandler(async (req, res) => {
  const { read, replied } = req.body;
  const update = {};
  if (typeof read !== 'undefined') update.read = !!read;
  if (typeof replied !== 'undefined') update.replied = !!replied;
  const message = await ContactMessage.findByIdAndUpdate(req.params.id, update, { new: true });
  if (!message) return res.status(404).json({ success: false, message: 'Message not found' });
  res.json({ success: true, data: message });
}));

router.delete('/contacts/:id', adminOnly, asyncHandler(async (req, res) => {
  await ContactMessage.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Banners (hero / promo / story)
// ============================================================
router.get('/banners', editorOrAdmin, asyncHandler(async (req, res) => {
  const banners = await Banner.find().sort({ order: 1, createdAt: -1 });
  res.json({ success: true, data: banners });
}));

router.post('/banners', editorOrAdmin, asyncHandler(async (req, res) => {
  const banner = await Banner.create(req.body);
  clearSiteCache();
  res.status(201).json({ success: true, data: banner });
}));

router.put('/banners/:id', editorOrAdmin, asyncHandler(async (req, res) => {
  const banner = await Banner.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!banner) return res.status(404).json({ success: false, message: 'Banner not found' });
  clearSiteCache();
  res.json({ success: true, data: banner });
}));

router.delete('/banners/:id', editorOrAdmin, asyncHandler(async (req, res) => {
  await Banner.findByIdAndDelete(req.params.id);
  clearSiteCache();
  res.json({ success: true, data: {} });
}));

// ============================================================
// Content Manager (site content with versioning)
// ============================================================
router.get('/content', editorOrAdmin, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const search = (req.query.search || '').toString().trim();
  const section = (req.query.section || '').toString().trim();
  const type = (req.query.type || '').toString().trim();
  const filter = {};
  if (search) filter.$or = [{ key: new RegExp(search, 'i') }, { label: new RegExp(search, 'i') }];
  if (section) filter.section = section;
  if (type) filter.type = type;

  const [items, total] = await Promise.all([
    Setting.find(filter).sort({ section: 1, key: 1 }).skip(skip).limit(limit),
    Setting.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.get('/content/sections', editorOrAdmin, asyncHandler(async (req, res) => {
  const sections = await Setting.distinct('section');
  res.json({ success: true, data: sections.sort() });
}));

// Full blueprint of every editable field (key, type, label, default...) grouped by section
router.get('/content/registry', editorOrAdmin, asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      sections: sectionsFromRegistry(),
      sectionLabels: SECTION_LABELS,
      total: CONTENT_REGISTRY.length,
    },
  });
}));

// Bootstrap/diff the registry into the DB. Existing fields keep their customized
// values — only metadata + defaults for missing keys are written. Idempotent.
router.post('/content/seed', editorOrAdmin, asyncHandler(async (req, res) => {
  const entries = Array.isArray(req.body && req.body.entries) ? req.body.entries : CONTENT_REGISTRY;
  let created = 0;
  let updated = 0;
  const keys = [];
  for (const entry of entries) {
    if (!entry || !entry.key) continue;
    const existing = await Setting.findOne({ key: entry.key });
    if (existing) {
      await Setting.findOneAndUpdate(
        { key: entry.key },
        {
          $set: {
            type: entry.type || existing.type,
            group: entry.group || existing.group,
            label: entry.label || existing.label,
            section: entry.section || existing.section,
            description: entry.description !== undefined ? entry.description : (existing.description || ''),
            placeholder: entry.placeholder !== undefined ? entry.placeholder : (existing.placeholder || ''),
            enabled: entry.enabled !== undefined ? entry.enabled : true,
          },
        },
        { new: true },
      );
      updated++;
    } else {
      await Setting.create({
        key: entry.key,
        value: entry.value,
        type: entry.type || 'text',
        group: entry.group || 'content',
        label: entry.label || entry.key,
        section: entry.section || 'general',
        description: entry.description || '',
        placeholder: entry.placeholder || '',
        enabled: entry.enabled !== undefined ? entry.enabled : true,
      });
      created++;
    }
    keys.push(entry.key);
  }
  clearSiteCache();
  res.json({ success: true, data: { created, updated, total: keys.length, keys } });
}));

router.get('/content/:key', editorOrAdmin, asyncHandler(async (req, res) => {
  const setting = await Setting.findOne({ key: req.params.key });
  if (!setting) return res.status(404).json({ success: false, message: 'Content not found' });
  res.json({ success: true, data: setting });
}));

router.put('/content/:key', editorOrAdmin, asyncHandler(async (req, res) => {
  const { value, label, description, placeholder, section, type, enabled } = req.body;
  const previous = await Setting.findOne({ key: req.params.key });

  if (previous) {
    await ContentVersion.create({
      contentKey: req.params.key,
      value: previous.value,
      previousValue: previous.value,
      updatedBy: req.user._id,
      updatedByName: req.user.name,
    });
  }

  const setting = await Setting.findOneAndUpdate(
    { key: req.params.key },
    {
      $set: {
        value,
        ...(label !== undefined && { label }),
        ...(description !== undefined && { description }),
        ...(placeholder !== undefined && { placeholder }),
        ...(section !== undefined && { section }),
        ...(type !== undefined && { type }),
        ...(enabled !== undefined && { enabled: !!enabled }),
        lastUpdatedBy: req.user._id,
      },
    },
    { upsert: true, new: true, runValidators: true },
  );
  clearSiteCache();
  res.json({ success: true, data: setting });
}));

router.post('/content/bulk', editorOrAdmin, asyncHandler(async (req, res) => {
  const entries = req.body || [];
  const keys = [];
  for (const entry of entries) {
    if (!entry.key) continue;
    const previous = await Setting.findOne({ key: entry.key });
    if (previous && JSON.stringify(previous.value) !== JSON.stringify(entry.value)) {
      await ContentVersion.create({
        contentKey: entry.key,
        value: entry.value,
        previousValue: previous.value,
        updatedBy: req.user._id,
        updatedByName: req.user.name,
      });
    }
    keys.push(entry.key);
    await Setting.findOneAndUpdate(
      { key: entry.key },
      {
        $set: {
          value: entry.value,
          type: entry.type || 'text',
          group: entry.group || 'content',
          label: entry.label || entry.key,
          section: entry.section || 'general',
          description: entry.description || '',
          placeholder: entry.placeholder || '',
          ...(entry.enabled !== undefined && { enabled: !!entry.enabled }),
          lastUpdatedBy: req.user._id,
        },
      },
      { upsert: true, new: true },
    );
  }
  clearSiteCache();
  res.json({ success: true, data: keys });
}));

router.delete('/content/:key', adminOnly, asyncHandler(async (req, res) => {
  const setting = await Setting.findOneAndDelete({ key: req.params.key });
  if (setting) {
    await ContentVersion.create({
      contentKey: req.params.key,
      value: null,
      previousValue: setting.value,
      updatedBy: req.user._id,
      updatedByName: req.user.name,
    });
  }
  clearSiteCache();
  res.json({ success: true, data: {} });
}));

router.get('/content/:key/versions', editorOrAdmin, asyncHandler(async (req, res) => {
  const versions = await ContentVersion.find({ contentKey: req.params.key })
    .sort({ createdAt: -1 })
    .limit(20)
    .populate('updatedBy', 'name email');
  res.json({ success: true, data: versions });
}));

router.post('/content/:key/revert/:versionId', adminOnly, asyncHandler(async (req, res) => {
  const version = await ContentVersion.findById(req.params.versionId);
  if (!version) return res.status(404).json({ success: false, message: 'Version not found' });

  const current = await Setting.findOne({ key: req.params.key });
  if (current) {
    await ContentVersion.create({
      contentKey: req.params.key,
      value: current.value,
      previousValue: current.value,
      updatedBy: req.user._id,
      updatedByName: req.user.name,
    });
  }

  const setting = await Setting.findOneAndUpdate(
    { key: req.params.key },
    { $set: { value: version.value, lastUpdatedBy: req.user._id } },
    { upsert: true, new: true },
  );
  clearSiteCache();
  res.json({ success: true, data: setting });
}));

// ============================================================
// Settings (site content / configuration)
// ============================================================
router.get('/settings', editorOrAdmin, asyncHandler(async (req, res) => {
  const settings = await Setting.find().sort({ group: 1, label: 1 });
  res.json({ success: true, data: settings });
}));

router.put('/settings/bulk', editorOrAdmin, asyncHandler(async (req, res) => {
  const entries = req.body || [];
  const keys = [];
  for (const entry of entries) {
    if (!entry.key) continue;
    keys.push(entry.key);
    await Setting.findOneAndUpdate(
      { key: entry.key },
      { $set: { value: entry.value, type: entry.type || 'text', group: entry.group || 'general', label: entry.label || entry.key } },
      { upsert: true, new: true },
    );
  }
  clearSiteCache();
  res.json({ success: true, data: keys });
}));

router.get('/settings/:key', editorOrAdmin, asyncHandler(async (req, res) => {
  const setting = await Setting.findOne({ key: req.params.key });
  if (!setting) return res.status(404).json({ success: false, message: 'Setting not found' });
  res.json({ success: true, data: setting });
}));

router.put('/settings/:key', editorOrAdmin, asyncHandler(async (req, res) => {
  const { value, type, group, label } = req.body;
  const setting = await Setting.findOneAndUpdate(
    { key: req.params.key },
    { $set: { value, type: type || 'text', group: group || 'general', label: label || req.params.key } },
    { upsert: true, new: true, runValidators: true },
  );
  clearSiteCache();
  res.json({ success: true, data: setting });
}));

router.delete('/settings/:key', editorOrAdmin, asyncHandler(async (req, res) => {
  await Setting.findOneAndDelete({ key: req.params.key });
  clearSiteCache();
  res.json({ success: true, data: {} });
}));

// ============================================================
// Business Documents (quotation, invoice, receipt, letterhead...)
// ============================================================
const DOC_PREFIX = {
  quotation: 'QUO',
  invoice: 'INV',
  receipt: 'RCT',
  credit_note: 'CRN',
  delivery_note: 'DNN',
  purchase_order: 'PO',
  letterhead: 'LTR',
  statement: 'STM',
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const computeTotals = (payload) => {
  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  const items = rawItems.map((it) => ({
    description: (it.description || '').trim(),
    quantity: Math.max(0, Number(it.quantity) || 0),
    unitPrice: Math.max(0, Number(it.unitPrice) || 0),
    amount: round2((Math.max(0, Number(it.quantity) || 0)) * (Math.max(0, Number(it.unitPrice) || 0))),
  })).filter((it) => it.description);
  const subtotal = items.reduce((sum, it) => sum + it.amount, 0);
  const discount = Math.max(0, Number(payload.discount) || 0);
  const taxRate = Math.min(100, Math.max(0, Number(payload.taxRate) || 0));
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = round2(taxable * (taxRate / 100));
  const shipping = Math.max(0, Number(payload.shipping) || 0);
  const total = round2(taxable + taxAmount + shipping);
  const amountPaid = Math.max(0, Number(payload.amountPaid) || 0);
  const balance = round2(Math.max(0, total - amountPaid));
  return { items, subtotal: round2(subtotal), discount: round2(Math.min(discount, subtotal)), taxRate, taxAmount, shipping, total, amountPaid, balance };
};

router.get('/documents/next-number', adminOnly, asyncHandler(async (req, res) => {
  const type = req.query.type || 'invoice';
  const prefix = DOC_PREFIX[type] || 'DOC';
  const year = new Date().getFullYear();
  const matches = await Document.countDocuments({
    type,
    number: new RegExp(`^${prefix}-${year}-`),
  });
  const number = `${prefix}-${year}-${String(matches + 1).padStart(4, '0')}`;
  res.json({ success: true, data: number });
}));

router.get('/documents', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const type = (req.query.type || '').toString().trim();
  const status = (req.query.status || '').toString().trim();
  const search = (req.query.search || '').toString().trim();
  const filter = {};
  if (type) filter.type = type;
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { number: new RegExp(search, 'i') },
      { title: new RegExp(search, 'i') },
      { 'party.name': new RegExp(search, 'i') },
    ];
  }

  const [items, total] = await Promise.all([
    Document.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Document.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.get('/documents/summary', adminOnly, asyncHandler(async (req, res) => {
  const year = new Date().getFullYear();
  const start = new Date(`${year}-01-01T00:00:00.000Z`);
  const [totalDocs, byType, invoiced, collected] = await Promise.all([
    Document.countDocuments(),
    Document.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Document.aggregate([
      { $match: { type: 'invoice', status: { $in: ['sent', 'approved', 'paid'] }, createdAt: { $gte: start } } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]),
    Document.aggregate([
      { $match: { type: 'receipt', status: { $ne: 'void' }, createdAt: { $gte: start } } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]),
  ]);
  res.json({
    success: true,
    data: {
      totalDocs,
      byType,
      yearInvoiced: invoiced[0]?.total || 0,
      yearCollected: collected[0]?.total || 0,
    },
  });
}));

router.get('/documents/:id', adminOnly, asyncHandler(async (req, res) => {
  const document = await Document.findById(req.params.id);
  if (!document) return res.status(404).json({ success: false, message: 'Document not found' });
  res.json({ success: true, data: document });
}));

router.post('/documents', adminOnly, asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (!body.type || !DOC_PREFIX[body.type]) {
    return res.status(400).json({ success: false, message: 'A valid document type is required' });
  }
  const totals = computeTotals(body);
  let number = (body.number || '').toString().trim();
  if (!number) {
    const prefix = DOC_PREFIX[body.type];
    const year = new Date().getFullYear();
    const matches = await Document.countDocuments({ type: body.type, number: new RegExp(`^${prefix}-${year}-`) });
    number = `${prefix}-${year}-${String(matches + 1).padStart(4, '0')}`;
  }
  const document = await Document.create({
    ...body,
    number,
    ...totals,
    sender: body.sender || {},
    party: body.party || {},
    createdBy: req.user._id,
  });
  res.status(201).json({ success: true, data: document });
}));

router.put('/documents/:id', adminOnly, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const totals = computeTotals(body);
  const document = await Document.findByIdAndUpdate(
    req.params.id,
    { ...body, ...totals },
    { new: true, runValidators: true },
  );
  if (!document) return res.status(404).json({ success: false, message: 'Document not found' });
  res.json({ success: true, data: document });
}));

router.delete('/documents/:id', adminOnly, asyncHandler(async (req, res) => {
  const document = await Document.findById(req.params.id);
  if (!document) return res.status(404).json({ success: false, message: 'Document not found' });
  if (document.status === 'paid') {
    return res.status(400).json({ success: false, message: 'Paid documents cannot be deleted. Mark as void instead.' });
  }
  await Document.findByIdAndDelete(req.params.id);
  res.json({ success: true, data: {} });
}));

// ============================================================
// Discount Codes
// ============================================================
router.get('/discounts', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const search = (req.query.search || '').toString().trim();
  const active = (req.query.active || '').toString().trim();
  const filter = {};
  if (search) filter.code = new RegExp(search, 'i');
  if (active === 'true' || active === 'false') filter.active = active === 'true';

  const [items, total] = await Promise.all([
    DiscountCode.find(filter).sort('-createdAt').skip(skip).limit(limit),
    DiscountCode.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

router.post('/discounts', adminOnly, validate(discountCodeSchema), asyncHandler(async (req, res) => {
  const discount = await DiscountCode.create(req.validated.body);
  clearSiteCache();
  res.status(201).json({ success: true, data: discount });
}));

router.get('/discounts/:id', adminOnly, validate(idParamSchema), asyncHandler(async (req, res) => {
  const discount = await DiscountCode.findById(req.validated.params.id);
  if (!discount) return res.status(404).json({ success: false, message: 'Discount not found' });
  res.json({ success: true, data: discount });
}));

router.put('/discounts/:id', adminOnly, validate(idParamSchema), asyncHandler(async (req, res) => {
  const discount = await DiscountCode.findByIdAndUpdate(
    req.validated.params.id,
    req.body,
    { new: true, runValidators: true }
  );
  if (!discount) return res.status(404).json({ success: false, message: 'Discount not found' });
  clearSiteCache();
  res.json({ success: true, data: discount });
}));

router.delete('/discounts/:id', adminOnly, validate(idParamSchema), asyncHandler(async (req, res) => {
  const discount = await DiscountCode.findByIdAndDelete(req.validated.params.id);
  if (!discount) return res.status(404).json({ success: false, message: 'Discount not found' });
  clearSiteCache();
  res.json({ success: true, data: {} });
}));

// ============================================================
// Inventory Adjustments & Audit
// ============================================================
router.post('/inventory/adjust', adminOnly, asyncHandler(async (req, res) => {
  const { productId, variantIndex, quantity, type, reason, reference } = req.body;

  if (!productId || variantIndex === undefined || !quantity || !type) {
    return res.status(400).json({ success: false, message: 'productId, variantIndex, quantity, and type are required' });
  }
  if (!['restock', 'adjustment'].includes(type)) {
    return res.status(400).json({ success: false, message: "type must be 'restock' or 'adjustment'" });
  }

  const product = await Product.findById(productId);
  if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

  const variant = product.variants[variantIndex];
  if (!variant) return res.status(404).json({ success: false, message: 'Variant not found' });

  const previousStock = variant.stock;
  const delta = type === 'restock' ? Math.abs(quantity) : -Math.abs(quantity);
  const newStock = Math.max(0, previousStock + delta);
  variant.stock = newStock;
  await product.save();

  await InventoryTransaction.create({
    product: product._id,
    variantIndex: Number(variantIndex),
    type,
    quantity: delta,
    previousStock,
    newStock,
    reason: reason || `Manual ${type}`,
    performedBy: req.user._id,
    performedByName: req.user.name,
  });

  await AuditLog.create({
    action: 'inventory.adjust',
    entity: 'Product',
    entityId: product._id,
    previousValue: { stock: previousStock },
    newValue: { stock: newStock, variantIndex },
    performedBy: req.user._id,
    performedByName: req.user.name,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    requestId: req.id,
  });

  res.json({ success: true, data: { product, variant, previousStock, newStock } });
}));

router.get('/inventory/transactions', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const product = (req.query.product || '').toString().trim();
  const type = (req.query.type || '').toString().trim();
  const filter = {};
  if (product) filter.product = product;
  if (type) filter.type = type;

  const [items, total] = await Promise.all([
    InventoryTransaction.find(filter)
      .populate('product', 'name slug')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit),
    InventoryTransaction.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

// ============================================================
// Audit Logs
// ============================================================
router.get('/audit-logs', adminOnly, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const action = (req.query.action || '').toString().trim();
  const entity = (req.query.entity || '').toString().trim();
  const filter = {};
  if (action) filter.action = new RegExp(action, 'i');
  if (entity) filter.entity = new RegExp(entity, 'i');

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort('-createdAt').skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) || 1, limit } });
}));

export default router;
