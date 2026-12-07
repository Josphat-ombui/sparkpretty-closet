import { useEffect, useState } from 'react';
import { Search, User, Clock, Mail, Shield, Activity } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { Card, PageHeader, Pagination, EmptyState } from '../../components/admin/ui.jsx';

const ACTION_LABEL = {
  'inventory.adjust': 'Inventory Adjustment',
  'product.create': 'Product Created',
  'product.update': 'Product Updated',
  'product.delete': 'Product Deleted',
  'order.create': 'Order Created',
  'order.status.update': 'Order Status Updated',
  'setting.update': 'Setting Updated',
  'setting.delete': 'Setting Deleted',
  'discount.create': 'Discount Created',
  'discount.update': 'Discount Updated',
  'user.create': 'User Created',
  'user.update': 'User Updated',
};

export default function AuditLogs() {
  const [state, setState] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  const load = (p = 1) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (actionFilter) params.set('action', actionFilter);
    if (entityFilter) params.set('entity', entityFilter);
    params.set('page', p);
    api.get(`/admin/audit-logs?${params.toString()}`)
      .then((r) => setState(r.data))
      .catch(() => toast.error('Failed to load audit log'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [actionFilter, entityFilter]);

  return (
    <div>
      <PageHeader
        title="Audit Log"
        subtitle={`Immutable record of admin actions (${state.total})`}
      />

      <Card pad={false}>
        <div className="p-4 border-b border-border flex flex-wrap gap-3 items-center">
          <input
            type="text"
            placeholder="Filter by action (e.g. inventory.adjust)..."
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); load(1); }}
            className="input-field w-auto max-w-md"
          />
          <input
            type="text"
            placeholder="Filter by entity (e.g. Product, Order)..."
            value={entityFilter}
            onChange={(e) => { setEntityFilter(e.target.value); load(1); }}
            className="input-field w-auto max-w-md"
          />
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            <div className="skeleton h-14 w-3/4" /><div className="skeleton h-14 w-2/3" />
          </div>
        ) : state.items.length === 0 ? (
          <EmptyState title="No audit entries" message="Admin actions will be logged here automatically." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-bg text-text-muted uppercase text-xs">
                <tr>
                  <th className="text-left px-5 py-3 font-semibold">Time</th>
                  <th className="text-left px-5 py-3 font-semibold">Action</th>
                  <th className="text-left px-5 py-3 font-semibold">Entity</th>
                  <th className="text-left px-5 py-3 font-semibold">Entity ID</th>
                  <th className="text-left px-5 py-3 font-semibold">Performed By</th>
                  <th className="text-left px-5 py-3 font-semibold">Request ID</th>
                  <th className="text-left px-5 py-3 font-semibold">IP Address</th>
                </tr>
              </thead>
              <tbody>
                {state.items.map((a) => (
                  <tr key={a._id} className="border-t border-border/50 hover:bg-bg/50 transition-colors">
                    <td className="px-5 py-3 text-xs text-text-light">
                      <span className="font-mono">{new Date(a.createdAt).toLocaleString()}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium text-text">{ACTION_LABEL[a.action] || a.action}</span>
                    </td>
                    <td className="px-5 py-3 text-xs text-text-light">{a.entity}</td>
                    <td className="px-5 py-3 text-xs font-mono text-text-light">{a.entityId ? String(a.entityId).slice(-8) : '—'}</td>
                    <td className="px-5 py-3 text-sm">{a.performedByName || 'System'}</td>
                    <td className="px-5 py-3 text-xs font-mono text-text-muted">{a.requestId ? String(a.requestId).slice(-8) : '—'}</td>
                    <td className="px-5 py-3 text-xs text-text-light">{a.ip || '—'}</td>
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

      <div className="mt-8 p-6 bg-bg rounded-card border border-border">
        <div className="flex items-start gap-3 mb-4">
          <Shield size={20} className="text-primary-dark mt-0.5" />
          <div>
            <h3 className="font-semibold text-text">Why audit logging matters</h3>
            <p className="text-sm text-text-muted mt-1">Every admin action (discount changes, inventory adjustments, order updates) is recorded with the user, timestamp, IP, and request ID. This provides full traceability for compliance and troubleshooting.</p>
          </div>
        </div>
        <div className="flex gap-4 text-xs text-text-muted">
          <div className="flex items-center gap-1">
            <Activity size={12} className="text-primary-dark" />
            <span>Real-time action tracking</span>
          </div>
          <div className="flex items-center gap-1">
            <User size={12} className="text-primary-dark" />
            <span>User attribution</span>
          </div>
          <div className="flex items-center gap-1">
            <Mail size={12} className="text-primary-dark" />
            <span>Before/after values</span>
          </div>
        </div>
      </div>
    </div>
  );
}
