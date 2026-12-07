import { useEffect, useState } from 'react';
import { Plus, Trash2, RefreshCw, Truck, Box, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../lib/api';
import { Card, PageHeader, Pagination, EmptyState, Modal } from '../../components/admin/ui.jsx';

const TYPE_LABEL = { restock: 'Restock', adjustment: 'Adjustment', sale: 'Sale', return: 'Return', release: 'Release', reservation: 'Reservation' };
const TYPE_COLOR = {
  restock: 'bg-success/10 text-success',
  adjustment: 'bg-primary/10 text-primary-dark',
  sale: 'bg-error/10 text-error',
  return: 'bg-warning/10 text-warning',
  release: 'bg-text/10 text-text',
  reservation: 'bg-text-muted/10 text-text-muted',
};

export default function Inventory() {
  const [txState, setTxState] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [formState, setFormState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [productFilter, setProductFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const loadTransactions = (p = 1) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (productFilter) params.set('product', productFilter);
    if (typeFilter) params.set('type', typeFilter);
    params.set('page', p);
    api.get(`/admin/inventory/transactions?${params.toString()}`)
      .then((r) => setTxState(r.data))
      .catch(() => toast.error('Failed to load transactions'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadTransactions(1); /* eslint-disable-next-line */ }, [productFilter, typeFilter]);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ productId: '', variantIndex: '', quantity: '', type: 'restock', reason: '' });

  const adjustStock = async () => {
    if (!adjustForm.productId || adjustForm.variantIndex === '' || !adjustForm.quantity || !adjustForm.type) {
      toast.error('All fields are required'); return;
    }
    try {
      await api.post('/admin/inventory/adjust', {
        productId: adjustForm.productId,
        variantIndex: Number(adjustForm.variantIndex),
        quantity: Math.abs(Number(adjustForm.quantity)),
        type: adjustForm.type,
        reason: adjustForm.reason || 'Manual adjustment',
      });
      toast.success('Stock adjusted');
      setAdjustOpen(false);
      loadTransactions(1);
    } catch (err) { toast.error(err.message || 'Adjustment failed'); }
  };

  return (
    <div>
      <PageHeader
        title="Inventory Control"
        subtitle="Manage stock levels and view stock movement history"
        actions={
          <button
            onClick={() => { setAdjustOpen(true); setAdjustForm({ productId: '', variantIndex: '', quantity: '', type: 'restock', reason: '' }); }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-semibold hover:bg-primary-dark transition-colors"
          >
            <Plus size={16} /> Adjust Stock
          </button>
        }
      />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Transactions List */}
        <div className="lg:col-span-8">
          <Card pad={false}>
            <div className="p-4 border-b border-border flex flex-wrap gap-3 items-center">
              <input
                type="text"
                placeholder="Filter by product ID..."
                value={productFilter}
                onChange={(e) => { setProductFilter(e.target.value); loadTransactions(1); }}
                className="input-field w-auto max-w-xs"
              />
              <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); loadTransactions(1); }} className="input-field w-auto">
                <option value="">All types</option>
                <option value="restock">Restock</option>
                <option value="adjustment">Adjustment</option>
                <option value="sale">Sale</option>
                <option value="return">Return</option>
                <option value="release">Release</option>
                <option value="reservation">Reservation</option>
              </select>
            </div>

            {loading ? (
              <div className="p-5 space-y-3">
                <div className="skeleton h-14 w-3/4" /><div className="skeleton h-14 w-2/3" />
              </div>
            ) : txState.items.length === 0 ? (
              <EmptyState title="No transactions" message="Stock movements will appear here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-bg text-text-muted uppercase text-xs">
                    <tr>
                      <th className="text-left px-5 py-3 font-semibold">Date</th>
                      <th className="text-left px-5 py-3 font-semibold">Product</th>
                      <th className="text-left px-5 py-3 font-semibold">Variant</th>
                      <th className="text-left px-5 py-3 font-semibold">Type</th>
                      <th className="text-right px-5 py-3 font-semibold">Qty</th>
                      <th className="text-right px-5 py-3 font-semibold">Previous</th>
                      <th className="text-right px-5 py-3 font-semibold">New</th>
                      <th className="text-left px-5 py-3 font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {txState.items.map((t) => (
                      <tr key={t._id} className="border-t border-border/50 hover:bg-bg/50 transition-colors">
                        <td className="px-5 py-3 text-xs text-text-light">{new Date(t.createdAt).toLocaleString()}</td>
                        <td className="px-5 py-3 text-sm font-medium">{t.product?.name || 'Unknown'}</td>
                        <td className="px-5 py-3 text-xs text-text-light">#{t.variantIndex}</td>
                        <td className="px-5 py-3">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${TYPE_COLOR[t.type]}`}>
                            {TYPE_LABEL[t.type] || t.type}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right font-medium">{t.quantity > 0 ? '+' : ''}{t.quantity}</td>
                        <td className="px-5 py-3 text-right text-text-light">{t.previousStock}</td>
                        <td className="px-5 py-3 text-right font-semibold">{t.newStock}</td>
                        <td className="px-5 py-3 text-xs text-text-light">{t.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {txState.pages > 1 && (
              <div className="px-5 pb-4"><Pagination page={txState.page} pages={txState.pages} total={txState.total} onPage={loadTransactions} /></div>
            )}
          </Card>
        </div>

        {/* Quick Adjust Form */}
        <div className="lg:col-span-4">
          <Card>
            <div className="p-6">
              <h3 className="font-heading text-lg font-semibold mb-6">Quick Stock Adjustment</h3>
              <p className="text-xs text-text-muted mb-6">Enter a product ID and variant index to restock or adjust inventory. An audit log entry is created automatically.</p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Product ID</label>
                  <input className="input-field" value={adjustForm.productId} onChange={(e) => setAdjustForm({ ...adjustForm, productId: e.target.value })} placeholder="64a7b1..." />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Variant Index</label>
                  <input className="input-field" type="number" value={adjustForm.variantIndex} onChange={(e) => setAdjustForm({ ...adjustForm, variantIndex: e.target.value })} placeholder="0" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Quantity</label>
                    <input className="input-field" type="number" value={adjustForm.quantity} onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })} placeholder="10" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Type</label>
                    <select className="input-field" value={adjustForm.type} onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}>
                      <option value="restock">Restock (+)</option>
                      <option value="adjustment">Adjustment (-)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1 uppercase tracking-wider text-text-muted">Reason</label>
                  <input className="input-field" value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} placeholder="New shipment arrived" />
                </div>
                <button onClick={adjustStock} className="w-full btn-primary py-3 text-sm font-semibold">Adjust Stock</button>
              </div>
            </div>
          </Card>

          <div className="mt-6 p-4 bg-bg rounded-card border border-border">
            <div className="flex items-start gap-3 mb-3">
              <AlertCircle size={18} className="text-warning mt-0.5" />
              <p className="text-sm text-text-light">
                Stock is automatically decremented when orders are created and restored when orders are cancelled. Use this page only for manual corrections.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Truck size={18} className="text-primary-dark mt-0.5" />
              <p className="text-sm text-text-light">Free shipping threshold: KSh 5,000 · Standard shipping: KSh 350 · Tax: 16% VAT</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
