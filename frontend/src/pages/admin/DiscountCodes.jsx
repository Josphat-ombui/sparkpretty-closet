import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, Clock, Percent, DollarSign } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { Card, PageHeader, Pagination, EmptyState, Modal, StatusPill } from '../../components/admin/ui.jsx';

const TYPE_LABEL = { percentage: 'Percentage', fixed: 'Fixed Amount' };
const TYPE_ICON = { percentage: <Percent size={16} />, fixed: <DollarSign size={16} /> };

export default function DiscountCodes() {
  const [state, setState] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const load = (p = 1) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filter) params.set('active', filter === 'active' ? 'true' : 'false');
    params.set('page', p);
    api.get(`/admin/discounts?${params.toString()}`)
      .then((r) => setState(r.data))
      .catch(() => toast.error('Failed to load discount codes'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [filter]);

  const openForm = (item = null) => {
    setEditingId(item?._id || null);
    setForm(item ? {
      code: item.code,
      type: item.type,
      value: String(item.value),
      minSpend: String(item.minSpend || 0),
      maxUses: String(item.maxUses || 0),
      perCustomerLimit: String(item.perCustomerLimit || 0),
      startsAt: item.startsAt ? new Date(item.startsAt).toISOString().slice(0, 16) : '',
      expiresAt: item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : '',
    } : { code: '', type: 'percentage', value: '', minSpend: '0', maxUses: '0', perCustomerLimit: '0', startsAt: '', expiresAt: '' });
    setFormModal(true);
  };

  const [formModal, setFormModal] = useState(false);

  const save = async () => {
    if (!form.code || !form.type || !form.value) {
      toast.error('Code, type, and value are required'); return;
    }
    const payload = {
      code: form.code.trim().toUpperCase(),
      type: form.type,
      value: Number(form.value),
      minSpend: Number(form.minSpend || 0),
      maxUses: Number(form.maxUses || 0) || 0,
      perCustomerLimit: Number(form.perCustomerLimit || 0) || 0,
      startsAt: form.startsAt || null,
      expiresAt: form.expiresAt || null,
      active: true,
    };
    try {
      if (editingId) {
        await api.put(`/admin/discounts/${editingId}`, payload);
        toast.success('Discount updated');
      } else {
        await api.post('/admin/discounts', payload);
        toast.success('Discount created');
      }
      setFormModal(false);
      load(state.page);
    } catch (err) { toast.error(err.message || 'Failed to save discount'); }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this discount code?')) return;
    try {
      await api.delete(`/admin/discounts/${id}`);
      toast.success('Discount deleted');
      load(state.page);
    } catch { toast.error('Failed to delete'); }
  };

  const toggleActive = async (item) => {
    try {
      await api.put(`/admin/discounts/${item._id}`, { ...item, active: !item.active });
      toast.success(`Discount ${!item.active ? 'activated' : 'deactivated'}`);
      load(state.page);
    } catch { toast.error('Failed to update discount'); }
  };

  return (
    <div>
      <PageHeader
        title="Discount Codes"
        subtitle={`Manage promo codes (${state.total})`}
        actions={
          <button
            onClick={() => openForm(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-semibold hover:bg-primary-dark transition-colors"
          >
            <Plus size={16} /> Add Code
          </button>
        }
      />

      <Card pad={false}>
        <div className="p-4 border-b border-border flex flex-wrap gap-3 items-center">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input-field w-auto">
            <option value="">All codes</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>
          <Link to="/admin/analytics" className="text-sm font-medium text-primary-dark hover:underline ml-auto">View Analytics →</Link>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            <div className="skeleton h-14 w-3/4" /><div className="skeleton h-14 w-2/3" />
          </div>
        ) : state.items.length === 0 ? (
          <EmptyState title="No discount codes" message="Create your first promo code to run promotions." action={
            <button onClick={() => openForm(null)} className="btn-primary text-sm px-4 py-2">Create Code</button>
          } />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-bg text-text-muted uppercase text-xs">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">Code</th>
                  <th className="text-left px-5 py-3 font-semibold">Type</th>
                  <th className="text-left px-5 py-3 font-semibold">Value</th>
                  <th className="text-left px-5 py-3 font-semibold">Min Spend</th>
                  <th className="text-left px-5 py-3 font-semibold">Uses</th>
                  <th className="text-left px-5 py-3 font-semibold">Expires</th>
                  <th className="text-left px-5 py-3 font-semibold">Status</th>
                  <th className="text-right px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.items.map((d) => (
                  <tr key={d._id} className="border-t border-border/50 hover:bg-bg/50 transition-colors">
                    <td className="px-5 py-3">
                      <span className="font-mono font-semibold text-text">{d.code}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-1.5 text-xs text-text">
                        {TYPE_ICON[d.type]} {TYPE_LABEL[d.type]}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium">{d.type === 'percentage' ? d.value + '%' : 'KSh ' + Number(d.value).toLocaleString()}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-text-light">{d.minSpend > 0 ? 'KSh ' + Number(d.minSpend).toLocaleString() : '—'}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-text-light">{d.usedCount} / {d.maxUses || '∞'}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-text-light text-xs">{d.expiresAt ? new Date(d.expiresAt).toLocaleDateString() : '—'}</span>
                    </td>
                    <td className="px-5 py-3">
                      <StatusPill
                        status={d.active ? 'active' : 'inactive'}
                        map={{
                          active: { color: 'text-success', bg: 'bg-success/10', label: 'Active' },
                          inactive: { color: 'text-error', bg: 'bg-error/10', label: 'Inactive' },
                        }}
                      />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => openForm(d)} className="p-2 rounded-lg text-text-light hover:text-primary hover:bg-primary/10 transition-colors" title="Edit"><Edit3 size={15} /></button>
                        <button onClick={() => toggleActive(d)} className="p-2 rounded-lg text-text-light hover:text-primary hover:bg-primary/10 transition-colors" title={d.active ? 'Deactivate' : 'Activate'}><Clock size={15} /></button>
                        <button onClick={() => remove(d._id)} className="p-2 rounded-lg text-text-light hover:text-error hover:bg-error/10 transition-colors" title="Delete"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {state.pages > 1 && (
          <div className="px-5 pb-4"><Pagination page={state.page} pages={state.pages} total={state.total} onPage={load} /></div>
        )}
      </Card>

      <Modal
        open={formModal}
        onClose={() => setFormModal(false)}
        title={editingId ? 'Edit Discount Code' : 'Create Discount Code'}
        size="md"
        footer={
          <>
            <button onClick={() => setFormModal(false)} className="btn-outline text-sm">Cancel</button>
            <button onClick={save} disabled={loading} className="btn-primary text-sm">{loading ? 'Saving...' : 'Save Code'}</button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Code</label>
                <input className="input-field" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="WELCOME20" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Type</label>
                <select className="input-field" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (KSh)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Value</label>
              <input className="input-field" type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder={form.type === 'percentage' ? '20' : '500'} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Min Spend (KSh)</label>
                <input className="input-field" type="number" value={form.minSpend} onChange={(e) => setForm({ ...form, minSpend: e.target.value })} placeholder="0" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Max Uses</label>
                <input className="input-field" type="number" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} placeholder="0 = unlimited" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Per Customer Limit</label>
              <input className="input-field" type="number" value={form.perCustomerLimit} onChange={(e) => setForm({ ...form, perCustomerLimit: e.target.value })} placeholder="0 = unlimited" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Starts At</label>
                <input className="input-field" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Expires At</label>
                <input className="input-field" type="datetime-local" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
              </div>
            </div>
            <p className="text-xs text-text-muted">Discount codes are applied at checkout and can be restricted by minimum spend and usage limits.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
