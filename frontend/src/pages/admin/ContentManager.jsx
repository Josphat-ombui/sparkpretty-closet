import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Save, Search, ChevronDown, ChevronRight, History,
  Undo2, Filter, FileText, Image as ImageIcon, Phone, Mail, Globe,
  Type, AlignLeft, Hash, List, Plus, Trash2, Copy, RotateCcw,
  RefreshCw, Eye, Download, Upload, LayoutGrid, Star,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { Card, PageHeader, Modal, EmptyState, StatusPill } from '../../components/admin/ui.jsx';
import ImageUpload from '../../components/admin/ImageUpload';

const SECTION_META = {
  general: { label: 'General / Site Info', icon: Globe },
  header: { label: 'Header & Navigation', icon: NavigationIcon },
  contact: { label: 'Contact Information', icon: Phone },
  social: { label: 'Social Links', icon: Mail },
  home_hero: { label: 'Home - Hero Section', icon: ImageIcon },
  home_categories: { label: 'Home - Categories', icon: LayoutGrid },
  home_story: { label: 'Home - Story', icon: FileText },
  home_tabs: { label: 'Home - Best Sellers', icon: Star },
  home_gallery: { label: 'Home - Gallery', icon: ImageIcon },
  home_testimonials: { label: 'Home - Testimonials', icon: AlignLeft },
  home_journal: { label: 'Home - Journal', icon: FileText },
  home_promo: { label: 'Home - Promo Banner', icon: FileText },
  home_newsletter: { label: 'Home - Newsletter', icon: Mail },
  home_cta: { label: 'Home - CTA', icon: FileText },
  home_trust: { label: 'Home - Trust Badges', icon: Hash },
  footer: { label: 'Footer', icon: FileText },
  about: { label: 'About Page', icon: FileText },
  contact_page: { label: 'Contact Page', icon: Phone },
  shopping: { label: 'Shopping & Products', icon: LayoutGrid },
  shipping: { label: 'Shipping & Trust', icon: RotateCcw },
  blog: { label: 'Blog & Journal', icon: FileText },
  size_guide: { label: 'Size Guide', icon: FileText },
  business: { label: 'Business Documents', icon: FileText },
  seo: { label: 'SEO Defaults', icon: Globe },
};

const NavigationIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12l2-2m0 0l2-2m0 0l2-2m0 0l2-2m0 0l2-2M21 12l-2 2m0 0l-2 2m0 0l-2 2m0 0l-2 2m0 0l-2 2M3 5h18M3 19h18" />
  </svg>
);

const TYPE_ICONS = {
  text: <Type size={13} className="text-text-muted" />,
  textarea: <AlignLeft size={13} className="text-text-muted" />,
  number: <Hash size={13} className="text-text-muted" />,
  boolean: <List size={13} className="text-text-muted" />,
  json: <List size={13} className="text-text-muted" />,
  image: <ImageIcon size={13} className="text-text-muted" />,
};
const FIELD_TYPES = ['text', 'textarea', 'number', 'boolean', 'json', 'image'];

function parseJSON(val) {
  if (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) {
    try { return JSON.parse(val); } catch { return val; }
  }
  return val;
}

function JSONEditor({ value, onChange }) {
  const [text, setText] = useState(
    typeof value === 'string' ? value : value != null ? JSON.stringify(value, null, 2) : ''
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (value != null && typeof value === 'object') {
      setText(JSON.stringify(value, null, 2));
    } else if (typeof value === 'string' && (value.startsWith('[') || value.startsWith('{'))) {
      try { setText(JSON.stringify(JSON.parse(value), null, 2)); } catch { setText(value); }
    } else {
      setText(String(value || ''));
    }
  }, [value]);

  const handleChange = (v) => {
    setText(v);
    try { const parsed = JSON.parse(v || '{}'); setError(''); onChange(parsed); }
    catch { setError('Invalid JSON'); }
  };

  return (
    <div className="flex flex-col gap-1">
      <textarea
        className="input-field font-mono text-xs w-full min-h-[100px]"
        rows={4}
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        spellCheck={false}
      />
      {error && <p className="text-error text-xs">{error}</p>}
    </div>
  );
}

function ContentField({ entry, onChange, isDirty, onSave, onReset, saving }) {
  const { key: k, type, value } = entry;
  const [localValue, setLocalValue] = useState(
    type === 'boolean' ? (value ? 'true' : 'false') : (value ?? '')
  );
  const [fieldSaving, setFieldSaving] = useState(false);

  const handleChange = (val) => {
    if (type === 'boolean') setLocalValue(val === 'true' ? 'true' : 'false');
    else if (type === 'number') setLocalValue(val);
    else setLocalValue(val);
    onChange(k, val);
  };

  const handleSave = async (e) => {
    e?.stopPropagation?.();
    if (fieldSaving) return;
    setFieldSaving(true);
    try {
      const finalVal = type === 'boolean' ? localValue === 'true'
        : type === 'number' ? Number(localValue) || 0
        : type === 'json' ? JSON.parse(localValue || '{}')
        : localValue;
      await onSave(k, finalVal, type);
      toast.success('Saved');
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setFieldSaving(false);
    }
  };

  const handleReset = async (e) => {
    e?.stopPropagation?.();
    if (!window.confirm(`Reset "${entry.label || k}" to original value?`)) return;
    try {
      await onReset(k, entry.value);
      setLocalValue(type === 'boolean' ? (entry.value ? 'true' : 'false') : (entry.value ?? ''));
      toast.success('Reset');
    } catch (err) { toast.error(err.message || 'Reset failed'); }
  };

  if (type === 'json') return (
    <div className="flex flex-col gap-2">
      <JSONEditor value={value} onChange={(v) => handleChange(v)} />
      <div className="flex items-center gap-2">
        <button onClick={handleSave} disabled={fieldSaving} className="px-3 py-1.5 text-xs rounded border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50">
          {fieldSaving ? 'Saving...' : 'Save'}
        </button>
        <button onClick={handleReset} className="px-3 py-1.5 text-xs rounded border border-border text-text-light hover:text-text hover:bg-bg transition-colors">
          Reset
        </button>
      </div>
    </div>
  );

  if (type === 'boolean') return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => handleChange(value ? 'false' : 'true')} className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${value ? 'bg-success/10 text-success border border-success/20' : 'bg-error/10 text-error border border-error/20'}`}>
        {value ? 'Yes' : 'No'}
      </button>
      <div className="flex items-center gap-2">
        <button onClick={handleSave} disabled={fieldSaving} className="px-3 py-1.5 text-xs rounded border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50">
          {fieldSaving ? 'Saving...' : 'Save'}
        </button>
        {isDirty && (
          <button onClick={handleReset} className="p-1.5 text-text-light hover:text-error rounded hover:bg-error/10" title="Reset">
            <RotateCcw size={14} />
          </button>
        )}
      </div>
    </div>
  );

  if (type === 'textarea') return (
    <div className="flex flex-col gap-2">
      <textarea className="input-field w-full" rows={3} value={localValue} onChange={(e) => handleChange(e.target.value)} />
      <div className="flex items-center gap-2">
        <button onClick={handleSave} disabled={fieldSaving} className="px-3 py-1.5 text-xs rounded border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50">
          {fieldSaving ? 'Saving...' : 'Save'}
        </button>
        {isDirty && (
          <button onClick={handleReset} className="px-3 py-1.5 text-xs rounded border border-border text-text-light hover:text-text hover:bg-bg transition-colors">
            Reset
          </button>
        )}
      </div>
    </div>
  );

  if (type === 'number') return (
    <div className="flex items-center gap-3">
      <input type="number" className="input-field w-24" value={localValue} onChange={(e) => handleChange(e.target.value === '' ? '' : Number(e.target.value))} />
      <div className="flex items-center gap-2">
        <button onClick={handleSave} disabled={fieldSaving} className="px-3 py-1.5 text-xs rounded border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50">
          {fieldSaving ? 'Saving...' : 'Save'}
        </button>
        {isDirty && (
          <button onClick={handleReset} className="px-3 py-1.5 text-xs rounded border border-border text-text-light hover:text-text hover:bg-bg transition-colors">
            Reset
          </button>
        )}
      </div>
    </div>
  );

  if (type === 'image' || k.includes('image') || k.includes('hero_image') || k.includes('story_image') || k.includes('logo') || k.includes('banner') || k.includes('photo') || k.includes('icon')) {
    const isImgDirty = isDirty;
    return (
      <div className="flex flex-col gap-3">
        <ImageUpload value={value} onChange={(v) => { setLocalValue(v); handleChange(v); }} previewHeight="h-24" />
        <div className="flex items-center gap-2">
          <button onClick={handleSave} disabled={fieldSaving} className="px-3 py-1.5 text-xs rounded border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50">
            {fieldSaving ? 'Saving...' : 'Save'}
          </button>
          {isImgDirty && (
            <button onClick={handleReset} className="px-3 py-1.5 text-xs rounded border border-border text-text-light hover:text-text hover:bg-bg transition-colors">
              Reset
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <input className="input-field w-full" value={localValue} onChange={(e) => handleChange(e.target.value)} />
      <button onClick={handleSave} disabled={fieldSaving} className="px-3 py-1.5 text-xs rounded border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50">
        {fieldSaving ? 'Saving...' : 'Save'}
      </button>
      {isDirty && (
        <button onClick={handleReset} className="px-3 py-1.5 text-xs rounded border border-border text-text-light hover:text-text hover:bg-bg transition-colors">
          Reset
        </button>
      )}
    </div>
  );
}

export default function ContentManager() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [edits, setEdits] = useState({}); // key -> { value, type }
  const [saving, setSaving] = useState({}); // key -> boolean
  const [expandedSections, setExpandedSections] = useState({});
  const [historyModal, setHistoryModal] = useState(null);
  const [versions, setVersions] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ key: '', label: '', section: 'general', type: 'text', value: '', description: '' });

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: '1', limit: '200' });
    if (search) params.set('search', search);
    if (sectionFilter) params.set('section', sectionFilter);
    api.get(`/admin/content?${params.toString()}`)
      .then((r) => {
        const list = (r.data?.items || []).map((s) => ({ ...s, value: parseJSON(s.value) }));
        setItems(list);
        const expanded = {};
        list.forEach((s) => { const sec = s.section || 'general'; if (expanded[sec] === undefined) expanded[sec] = true; });
        setExpandedSections(expanded);
      })
      .catch(() => toast.error('Failed to load content'))
      .finally(() => setLoading(false));
  }, [search, sectionFilter]);

  useEffect(() => { load(); }, [load]);

  const onChange = useCallback((key, value) => {
    setEdits((prev) => ({ ...prev, [key]: value }));
  }, []);

  const saveField = async (key, value, type) => {
    const item = items.find((x) => x.key === key);
    const payload = {
      key,
      value: typeof value === 'object' ? JSON.stringify(value) : value,
      type: item?.type || type || 'text',
      group: item?.group || 'content',
      label: item?.label || key,
      section: item?.section || 'general',
      description: item?.description || '',
    };
    await api.post('/admin/content/bulk', [payload]);
    setEdits((prev) => { const next = { ...prev }; delete next[key]; return next; });
    load();
  };

  const resetField = async (key, originalValue) => {
    const item = items.find((x) => x.key === key);
    await api.put(`/admin/content/${key}`, {
      key,
      value: typeof originalValue === 'object' ? JSON.stringify(originalValue) : originalValue,
      type: item?.type || 'text',
      group: item?.group || 'content',
      label: item?.label || key,
      section: item?.section || 'general',
      description: item?.description || '',
    });
    setEdits((prev) => { const next = { ...prev }; delete next[key]; return next; });
    load();
  };

  const saveAll = async () => {
    const dirtyKeys = Object.keys(edits);
    if (!dirtyKeys.length) return toast('No unsaved changes');
    setSaving({ ...edits, _all: true });
    const payload = dirtyKeys.map((k) => {
      const item = items.find((x) => x.key === k);
      return {
        key: k,
        value: typeof edits[k] === 'object' ? JSON.stringify(edits[k]) : edits[k],
        type: item?.type || 'text',
        group: item?.group || 'content',
        label: item?.label || k,
        section: item?.section || 'general',
        description: item?.description || '',
      };
    });
    try {
      await api.post('/admin/content/bulk', payload);
      toast.success(`Published ${dirtyKeys.length} change${dirtyKeys.length > 1 ? 's' : ''}`);
      setEdits({});
      setSaving({});
      load();
    } catch (err) {
      toast.error(err.message || 'Publish failed');
      setSaving({});
    }
  };

  const openHistory = async (key) => {
    setHistoryModal(key);
    try {
      const r = await api.get(`/admin/content/${key}/versions`);
      setVersions(r.data || []);
    } catch { setVersions([]); }
  };

  const revert = async (versionId, key) => {
    if (!window.confirm('Revert to this version?')) return;
    try {
      await api.post(`/admin/content/${key}/revert/${versionId}`);
      toast.success('Reverted to previous version');
      setHistoryModal(null);
      setVersions([]);
      load();
    } catch (err) { toast.error(err.message || 'Revert failed'); }
  };

  const deleteField = async (key) => {
    if (!window.confirm(`Delete "${key}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/content/${key}`);
      toast.success('Field deleted');
      setEdits((prev) => { const next = { ...prev }; delete next[key]; return next; });
      load();
    } catch (err) { toast.error(err.message || 'Delete failed'); }
  };

  const addField = async (e) => {
    e.preventDefault();
    const key = addForm.key.trim();
    if (!key) return toast.error('Key is required');
    try {
      let finalValue = addForm.value;
      if (addForm.type === 'number') finalValue = Number(addForm.value) || 0;
      else if (addForm.type === 'boolean') finalValue = addForm.value === 'true';
      else if (addForm.type === 'json') {
        try { finalValue = JSON.parse(addForm.value || '{}'); } catch { finalValue = {}; }
      }
      await api.put(`/admin/content/${key}`, {
        key,
        value: typeof finalValue === 'object' ? JSON.stringify(finalValue) : finalValue,
        type: addForm.type,
        group: addForm.group || 'content',
        label: addForm.label || key,
        section: addForm.section || 'general',
        description: addForm.description || '',
      });
      toast.success('Content field created');
      setShowAdd(false);
      setAddForm({ key: '', label: '', section: 'general', type: 'text', value: '', description: '' });
      load();
    } catch (err) { toast.error(err.message || 'Failed to create'); }
  };

  const copyKey = (key) => {
    navigator.clipboard.writeText(key);
    toast.success('Key copied');
  };

  // Filter and group
  const filteredItems = useMemo(() => {
    let list = items;
    if (search) {
      const s = search.toLowerCase();
      list = list.filter((i) =>
        i.key.toLowerCase().includes(s) ||
        (i.label || '').toLowerCase().includes(s) ||
        (i.description || '').toLowerCase().includes(s)
      );
    }
    if (sectionFilter) list = list.filter((i) => i.section === sectionFilter);
    return list;
  }, [items, search, sectionFilter]);

  const sections = useMemo(() => {
    const map = {};
    filteredItems.forEach((item) => {
      const sec = item.section || 'general';
      if (!map[sec]) map[sec] = [];
      map[sec].push(item);
    });
    return map;
  }, [filteredItems]);

  const dirtyCount = Object.keys(edits).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content Manager"
        subtitle="Edit all website content from one place. Changes save instantly to the live site."
        actions={
          <div className="flex items-center gap-2">
            {dirtyCount > 0 && (
              <span className="px-2 py-1 rounded bg-warning/10 text-warning text-xs font-medium">{dirtyCount} unsaved</span>
            )}
            <button onClick={() => setShowAdd(true)} className="btn-outline flex items-center gap-2 text-sm hidden sm:block">
              <Plus size={16} /> Add Field
            </button>
            <button onClick={saveAll} disabled={!dirtyCount || Object.values(saving).includes(true)} className="btn-primary flex items-center gap-2 text-sm disabled:opacity-50">
              {Object.values(saving).includes(true) ? 'Publishing...' : <><Save size={16} /> Publish All</>}
            </button>
          </div>
        }
      />

      <Card pad={false} className="mb-4">
        <div className="p-4 border-b border-border flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input className="input-field pl-9" placeholder="Search fields by key, label, or description..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)} className="input-field w-auto max-w-xs">
            <option value="">All sections</option>
            {Object.keys(SECTION_META).map((s) => (
              <option key={s} value={s}>{SECTION_META[s]?.label || s}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <button onClick={() => setExpandedSections(Object.fromEntries(Object.keys(sections).map((s) => [s, true])))} className="btn-outline text-xs px-2 py-1.5">Expand All</button>
            <button onClick={() => setExpandedSections(Object.fromEntries(Object.keys(sections).map((s) => [s, false])))} className="btn-outline text-xs px-2 py-1.5">Collapse All</button>
            <button onClick={load} className="btn-outline text-sm px-4"><RefreshCw size={14} className="inline mr-1" />Refresh</button>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4"><div className="skeleton h-40" /><div className="skeleton h-40" /><div className="skeleton h-40" /></div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No content found"
          message="Run the content seed script to populate default fields, or add your first field below."
          action={
            <button onClick={() => setShowAdd(true)} className="btn-primary text-sm px-4 py-2">Add Content Field</button>
          }
        />
      ) : (
        Object.entries(sections).map(([sec, entries]) => {
          const meta = SECTION_META[sec] || { label: sec, icon: <FileText size={16} className="text-text-muted" /> };
          const Icon = typeof meta.icon === 'function' ? meta.icon : () => <FileText size={16} className="text-text-muted" />;
          const expanded = expandedSections[sec] !== false;
          const sectionDirty = entries.filter((e) => e.key in edits).length;

          return (
            <div key={sec} className="mb-5 border border-border rounded-xl overflow-hidden shadow-sm">
              <button
                onClick={() => toggleSection(sec)}
                className="w-full flex items-center gap-3 px-5 py-4 bg-white border-b border-border hover:bg-bg/50 transition-colors"
              >
                <Icon size={15} className="text-primary" />
                <span className="font-heading font-semibold text-sm">{meta.label}</span>
                <span className="ml-auto text-xs text-text-muted bg-bg px-2 py-0.5 rounded-full">{entries.length}</span>
                {sectionDirty > 0 && (
                  <span className="px-2 py-0.5 rounded bg-warning/10 text-warning text-xs font-medium">{sectionDirty} unsaved</span>
                )}
                {expanded ? <ChevronDown size={16} className="text-text-muted" /> : <ChevronRight size={16} className="text-text-muted" />}
              </button>
              {expanded && (
                <div className="bg-white divide-y divide-border/50">
                  {entries.map((entry) => {
                    const isDirty = entry.key in edits;
                    const fieldSaving = saving[entry.key];
                    return (
                      <div key={entry.key} className={`px-5 py-4 ${isDirty ? 'bg-warning/5' : ''} hover:bg-bg/30 transition-colors group`}>
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="text-[10px] font-mono text-text-muted bg-bg px-2 py-0.5 rounded">{entry.type}</span>
                              {isDirty && <span className="w-2.5 h-2.5 rounded-full bg-warning" title="Unsaved changes" />}
                              <span className="ml-auto text-xs text-text-muted">{entry.group}</span>
                            </div>
                            <label className="text-sm font-medium text-text truncate block">{entry.label || entry.key}</label>
                            <p className="text-xs text-text-muted truncate max-w-[400px]">{entry.description || 'No description'}</p>
                            <ContentField
                              entry={entry}
                              onChange={onChange}
                              isDirty={isDirty}
                              onSave={saveField}
                              onReset={resetField}
                              saving={fieldSaving}
                            />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button onClick={() => copyKey(entry.key)} className="p-2 text-text-light hover:text-primary rounded hover:bg-primary/5 transition-colors" title="Copy key">
                              <Copy size={14} />
                            </button>
                            <button onClick={() => openHistory(entry.key)} className="p-2 text-text-light hover:text-primary-dark rounded hover:bg-primary/5 transition-colors" title="Version history">
                              <History size={14} />
                            </button>
                            <button onClick={() => deleteField(entry.key)} className="p-2 text-text-light hover:text-error rounded hover:bg-error/5 transition-colors" title="Delete field">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}

      <Modal
        open={!!historyModal}
        onClose={() => { setHistoryModal(null); setVersions([]); }}
        title={`Version History — ${historyModal || ''}`}
        size="lg"
      >
        {versions.length === 0 ? (
          <p className="text-text-muted text-center py-8">No version history for this field.</p>
        ) : (
          <div className="space-y-3 max-h-[70vh] overflow-y-auto">
            {versions.map((v) => (
              <div key={v._id} className="flex items-start justify-between gap-4 p-4 bg-bg rounded-xl border border-border/50">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium break-all">{String(v.value).slice(0, 200)}</p>
                  <p className="text-xs text-text-muted mt-1 flex items-center gap-2">
                    <span>By {v.updatedByName || 'Unknown'}</span>
                    <span>·</span>
                    <span>{new Date(v.createdAt).toLocaleString()}</span>
                  </p>
                </div>
                <button onClick={() => revert(v._id, historyModal)} className="btn-outline text-xs flex items-center gap-1 shrink-0">
                  <Undo2 size={12} /> Revert
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={showAdd}
        onClose={() => { setShowAdd(false); setAddForm({ key: '', label: '', section: 'general', type: 'text', value: '', description: '' }); }}
        title="Add Content Field"
        size="sm"
        footer={
          <>
            <button onClick={() => { setShowAdd(false); setAddForm({ key: '', label: '', section: 'general', type: 'text', value: '', description: '' }); }} className="btn-outline text-sm">Cancel</button>
            <button type="submit" form="add-field-form" className="btn-primary text-sm">Create Field</button>
          </>
        }
      >
        <form id="add-field-form" onSubmit={addField} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Field Key</label>
              <input
                className="input-field font-mono text-sm"
                value={addForm.key}
                onChange={(e) => setAddForm((prev) => ({ ...prev, key: e.target.value.replace(/[^a-z0-9_]/gi, '_').toLowerCase() }))}
                placeholder="home_hero_heading"
                required
              />
              <p className="text-xs text-text-muted mt-1">Used in code: <code className="font-mono text-xs">get('{addForm.key || 'your_key'}', fallback)</code></p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Label</label>
              <input className="input-field" value={addForm.label} onChange={(e) => setAddForm((prev) => ({ ...prev, label: e.target.value }))} placeholder="Home hero heading" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Section</label>
              <select className="input-field" value={addForm.section} onChange={(e) => setAddForm((prev) => ({ ...prev, section: e.target.value }))}>
                {Object.keys(SECTION_META).map((s) => (
                  <option key={s} value={s}>{SECTION_META[s]?.label || s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Type</label>
              <select className="input-field" value={addForm.type} onChange={(e) => setAddForm((prev) => ({ ...prev, type: e.target.value, value: e.target.value === 'json' ? '{}' : e.target.value === 'boolean' ? 'true' : '' }))}>
                {FIELD_TYPES.map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Description</label>
            <input className="input-field" value={addForm.description} onChange={(e) => setAddForm((prev) => ({ ...prev, description: e.target.value }))} placeholder="Helper text shown in admin" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Default Value</label>
            {addForm.type === 'textarea' ? (
              <textarea className="input-field" rows={2} value={addForm.value} onChange={(e) => setAddForm((prev) => ({ ...prev, value: e.target.value }))} />
            ) : addForm.type === 'boolean' ? (
              <select className="input-field" value={addForm.value === 'true' ? 'true' : 'false'} onChange={(e) => setAddForm((prev) => ({ ...prev, value: e.target.value }))}>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            ) : addForm.type === 'number' ? (
              <input type="number" className="input-field" value={addForm.value} onChange={(e) => setAddForm((prev) => ({ ...prev, value: e.target.value }))} />
            ) : addForm.type === 'json' ? (
              <textarea className="input-field font-mono text-xs" rows={3} value={addForm.value} onChange={(e) => setAddForm((prev) => ({ ...prev, value: e.target.value }))} spellCheck={false} placeholder='{}' />
            ) : addForm.type === 'image' ? (
              <ImageUpload value={addForm.value} onChange={(v) => setAddForm((prev) => ({ ...prev, value: v }))} previewHeight="h-20" />
            ) : (
              <input className="input-field" value={addForm.value} onChange={(e) => setAddForm((prev) => ({ ...prev, value: e.target.value }))} />
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}