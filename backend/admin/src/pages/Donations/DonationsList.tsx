import { Fragment, useEffect, useState } from 'react';
import api from '../../api';
import { useAuth } from '../../App';

interface Donation {
  id: string;
  type?: string;
  status?: string;
  amount: number;
  currency: string;
  donorName: string | null;
  donorFullName?: string | null;
  concept?: string | null;
  donorEmail: string | null;
  donorDni: string | null;
  paidAt?: string | null;
  createdAt: string;
  stripeSubscriptionId?: string | null;
  stripeProduct?: { nameEs: string } | null;
}

interface SubscriptionSummary {
  total: number;
  // El visor de donaciones solo recibe el total.
  payments?: { id: string; period: string; paidAt: string; amount: number; refunded: number }[];
}

interface PaginatedResponse {
  data: Donation[];
  total: number;
  page: number;
  totalPages: number;
}

const STATUS_BADGES: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  completed: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  canceled: 'bg-gray-100 text-gray-500',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  completed: 'Completado',
  failed: 'Fallido',
  canceled: 'Cancelado',
};

export default function DonationsList() {
  const { user } = useAuth();
  const isViewer = user?.role === 'donations_viewer';
  const [data, setData] = useState<PaginatedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  // Cobros por suscripción (id de donación → resumen; null = Stripe no respondió).
  const [summaries, setSummaries] = useState<Record<string, SubscriptionSummary | null>>({});
  const [loadingSummaries, setLoadingSummaries] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Al visor no le llega el id de Stripe, pero solo ve completadas, que siempre lo tienen.
  const hasPayments = (d: Donation) => d.type === 'subscription' && (isViewer || Boolean(d.stripeSubscriptionId));

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page) });
    if (statusFilter) params.set('status', statusFilter);
    if (typeFilter) params.set('type', typeFilter);
    api.get(`/admin/donations?${params}`)
      .then(r => setData(r.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [page, statusFilter, typeFilter]);

  useEffect(() => {
    setExpanded(null);
    setSummaries({});
    const ids = (data?.data ?? []).filter(hasPayments).map(d => d.id);
    if (ids.length === 0) return;
    let stale = false;
    setLoadingSummaries(true);
    api.get(`/admin/donations/payments?ids=${ids.join(',')}`)
      .then(r => { if (!stale) setSummaries(r.data); })
      .catch(() => { /* cada fila muestra «No disponible» */ })
      .finally(() => { if (!stale) setLoadingSummaries(false); });
    return () => { stale = true; };
  }, [data]);

  const formatAmount = (cents: number) => `${(cents / 100).toFixed(2)}€`;
  const formatDate = (d: string) => new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formatMonth = (d: string) => {
    const text = new Date(d).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  const renderTotal = (d: Donation) => {
    if (!hasPayments(d)) return <span className="text-gray-400">—</span>;
    const summary = summaries[d.id];
    if (!summary) {
      return <span className="text-xs text-gray-400">{loadingSummaries ? 'Cargando…' : 'No disponible'}</span>;
    }
    if (!summary.payments) return <span className="font-semibold text-gray-900">{formatAmount(summary.total)}</span>;
    const open = expanded === d.id;
    return (
      <button
        type="button"
        onClick={() => setExpanded(open ? null : d.id)}
        aria-expanded={open}
        className="text-left whitespace-nowrap text-primary-800 hover:underline"
      >
        <span className="font-semibold">{formatAmount(summary.total)}</span>
        <span className="ml-1 text-xs text-gray-500">
          {summary.payments.length} {summary.payments.length === 1 ? 'cobro' : 'cobros'} {open ? '▴' : '▾'}
        </span>
      </button>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-800">
          {isViewer ? 'Donaciones realizadas' : 'Historial de donaciones'}
        </h3>
        {!isViewer && (
          <div className="flex gap-2">
            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-800"
            >
              <option value="">Todos los estados</option>
              <option value="pending">Pendiente</option>
              <option value="completed">Completado</option>
              <option value="failed">Fallido</option>
              <option value="canceled">Cancelado</option>
            </select>
            <select
              value={typeFilter}
              onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-800"
            >
              <option value="">Todos los tipos</option>
              <option value="one_time">Única</option>
              <option value="subscription">Suscripción</option>
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-800"></div>
        </div>
      ) : !data || data.data.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <div className="text-4xl mb-3">💸</div>
          <p>No hay donaciones{statusFilter || typeFilter ? ' con estos filtros' : ' todavía'}.</p>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Fecha</th>
                  {!isViewer && <th className="text-left px-4 py-3 font-medium text-gray-600">Tipo</th>}
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Importe</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Total cobrado</th>
                  {!isViewer && <th className="text-left px-4 py-3 font-medium text-gray-600">Estado</th>}
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Donante</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">DNI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.data.map(d => (
                  <Fragment key={d.id}>
                  <tr className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(d.createdAt)}</td>
                    {!isViewer && (
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                          d.type === 'subscription' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
                        }`}>
                          {d.type === 'subscription'
                            ? (d.stripeProduct?.nameEs || 'Suscripción')
                            : 'Única'}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-3 font-semibold text-gray-900">{formatAmount(d.amount)}</td>
                    <td className="px-4 py-3">{renderTotal(d)}</td>
                    {!isViewer && (
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_BADGES[d.status || ''] || 'bg-gray-100 text-gray-500'}`}>
                          {STATUS_LABELS[d.status || ''] || d.status}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-3 text-gray-700">
                      {d.donorFullName || d.donorName || '—'}
                      {d.concept && <div className="text-xs text-gray-500">{d.concept}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{d.donorEmail || '—'}</td>
                    <td className="px-4 py-3 text-gray-600 font-mono text-xs">{d.donorDni || '—'}</td>
                  </tr>
                  {expanded === d.id && summaries[d.id]?.payments && (
                    <tr className="bg-gray-50">
                      <td colSpan={8} className="px-4 py-3">
                        <table className="text-sm">
                          <thead>
                            <tr className="text-left text-xs text-gray-500">
                              <th className="pr-8 pb-1 font-medium">Mes</th>
                              <th className="pr-8 pb-1 font-medium">Cobrado el</th>
                              <th className="pb-1 font-medium text-right">Cantidad</th>
                            </tr>
                          </thead>
                          <tbody>
                            {summaries[d.id]!.payments!.map(p => (
                              <tr key={p.id}>
                                <td className="pr-8 py-1 text-gray-700">{formatMonth(p.period)}</td>
                                <td className="pr-8 py-1 text-gray-500">{formatDate(p.paidAt)}</td>
                                <td className="py-1 text-right font-semibold text-gray-900">
                                  {formatAmount(p.amount)}
                                  {p.refunded > 0 && (
                                    <span className="ml-2 text-xs font-normal text-red-600">devuelto {formatAmount(p.refunded)}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 text-sm text-gray-600">
              <span>Total: {data.total} donaciones</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40"
                >
                  ← Anterior
                </button>
                <span className="px-3 py-1">Página {page} de {data.totalPages}</span>
                <button
                  onClick={() => setPage(p => Math.min(data.totalPages, p + 1))}
                  disabled={page === data.totalPages}
                  className="px-3 py-1 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40"
                >
                  Siguiente →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
