import { notify, useToastFeedback } from '../../components/feedback/Toast';
import { orderNextAction, orderQueues, orderStatusLabel, reservationDeadline } from '../../utils/order-status';
import { ChevronDown, Search } from 'lucide-react';
import { Pagination } from '../../components/catalog/Pagination';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../../services/api';
import type { DataResponse, ListResponse } from '../../types/catalog';
import { formatBRL } from '../../utils/money';
import { installmentLabel, paymentMethodLabel } from '../../utils/order-whatsapp';
import { printOrder } from '../../utils/print-order';
import { LineThumb } from '../../components/catalog/LineThumb';
import { Notice, PageHeader } from './ui';

type AdminOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalCents: number;
  subtotalCents?: number;
  shippingCostCents?: number;
  discountAmountCents?: number;
  paymentMethod: string;
  creditInstallments?: number | null;
  creditInterestCents?: number;
  orderStatus: string;
  reservationExpiresAt?: string | null;
  reservationExpiredAt?: string | null;
  createdAt: string;
  address: { street?: string; number?: string; complement?: string; neighborhood?: string; city?: string; state?: string; postalCode?: string };
  items: { id: string; name: string; sku: string; quantity: number; lineTotalCents: number; imageUrl?: string | null; categorySlug?: string; slug?: string }[];
};

export function OrdersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState('');
  useToastFeedback(error, 'warning');
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [params, setParams] = useSearchParams();
  const requestedStatus = params.get('status') ?? '';
  const status = Object.hasOwn(orderStatusLabel, requestedStatus) ? requestedStatus : 'ALL';
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const orders = useQuery({
    queryKey: ['admin', 'orders', page, query, status, startDate, endDate],
    queryFn: () => apiGet<ListResponse<AdminOrder>>(`/api/admin/orders?page=${page}&status=${status}&q=${encodeURIComponent(query)}${startDate ? `&startDate=${startDate}` : ''}${endDate ? `&endDate=${endDate}` : ''}`),
  });
  const detail = useQuery({
    queryKey: ['admin', 'order', selected],
    enabled: Boolean(selected),
    queryFn: () => apiGet<DataResponse<AdminOrder>>(`/api/admin/orders/${selected}`),
  });

  async function cancel(id: string) {
    const target = list.find((item) => item.id === id);
    if (!target || !window.confirm(`Cancelar o pedido ${target.orderNumber} de ${target.customerName}? O estoque dos produtos será devolvido.`)) return;
    setError('');
    setCancelling(id);
    try {
      await apiSend(`/api/admin/orders/${id}/cancel`, 'POST');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'order', id] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      await queryClient.invalidateQueries({ queryKey: ['home'] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível cancelar.');
    } finally {
      setCancelling(null);
    }
  }

  const order = detail.data?.data;
  const list = orders.data?.data ?? [];

  function filterStatus(next: string) {
    setParams(next === 'ALL' ? {} : { status: next });
    setPage(1);
    setSelected(null);
  }

  async function advance(target: AdminOrder) {
    setAdvancing(true);
    try {
      await apiSend(`/api/admin/orders/${target.id}/status`, 'PATCH', { from: target.orderStatus });
      notify('Situação do pedido atualizada.');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Não foi possível atualizar o pedido.', 'warning');
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'order', target.id] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
      setAdvancing(false);
    }
  }

  return (
    <div>
      <PageHeader title="Pedidos" />
      <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Filas de trabalho">
        {orderQueues.map(queue => (
          <button type="button" key={queue.status} className={`min-h-11 rounded-xl border px-3 py-2 text-sm ${status === queue.status ? 'border-magenta-400 bg-blush-100 text-magenta-700' : 'border-blush-200 bg-white hover:bg-blush-50'}`}
            aria-pressed={status === queue.status} onClick={() => filterStatus(status === queue.status ? 'ALL' : queue.status)}>{queue.label}</button>
        ))}
      </div>
      <form className="admin-panel mb-5 flex flex-col gap-3 rounded-2xl border border-blush-200 bg-white p-4 sm:flex-row sm:flex-wrap lg:flex-nowrap" onSubmit={(event) => { event.preventDefault(); setQuery(searchInput.trim()); setPage(1); }}>
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Buscar pedido, cliente, telefone ou e-mail</span>
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
          <input className="field pl-10" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Pedido, cliente, telefone ou e-mail" />
        </label>
        <label className="sm:w-56">
          <span className="sr-only">Filtrar por situação</span>
          <select className="field rounded-2xl bg-white" value={status} onChange={(event) => filterStatus(event.target.value)}>
            <option value="ALL">Todas as situações</option>
            {Object.entries(orderStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs text-ink-500">De<input aria-label="Data inicial" type="date" className="field mt-1" value={startDate} max={endDate || undefined} onChange={(event) => { setStartDate(event.target.value); setPage(1); }} /></label>
        <label className="text-xs text-ink-500">Até<input aria-label="Data final" type="date" className="field mt-1" value={endDate} min={startDate || undefined} onChange={(event) => { setEndDate(event.target.value); setPage(1); }} /></label>
        <button type="submit" className="btn-cart w-auto px-5">Buscar</button>
      </form>
      {orders.isError ? <div className="mb-4"><Notice>Não foi possível carregar os pedidos. Confira sua conexão e tente novamente.</Notice><button type="button" className="admin-secondary-button mt-2" onClick={() => void orders.refetch()}>Tentar novamente</button></div> : null}
      <div className="space-y-3">
        {list.map((item) => {
          const open = selected === item.id;
          return (
            <article key={item.id} className={`admin-order-card overflow-hidden rounded-[1.75rem] border bg-white shadow-sm ${open ? 'border-magenta-400' : 'border-blush-200'}`}>
              <button type="button" aria-expanded={open} className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-4 text-left hover:bg-blush-50 sm:px-5" onClick={() => setSelected(open ? null : item.id)}>
                <span>
                  <span className="block font-medium text-ink-900">{item.orderNumber}</span>
                  <span className="mt-0.5 block text-sm text-ink-500">{item.customerName}{item.customerEmail ? '' : ' · Compra sem conta'} · {new Date(item.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Recife' })}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold text-price">{formatBRL(item.totalCents)}</span>
                  <StatusChip status={item.orderStatus} label={item.reservationExpiredAt ? 'Reserva expirada' : orderStatusLabel[item.orderStatus] ?? item.orderStatus} /><ChevronDown size={16} className={`text-ink-500 transition-transform ${open ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {open ? (
                <div className="border-t border-blush-100 px-4 py-4 text-sm sm:px-5">
                  {!order && detail.isError ? <div><Notice>Não foi possível carregar os detalhes do pedido.</Notice><button type="button" className="admin-secondary-button mt-2" onClick={() => void detail.refetch()}>Tentar novamente</button></div> : null}
                  {!order && !detail.isError ? <p className="text-ink-500">Carregando pedido...</p> : null}
                  {order && order.id === item.id ? (
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
                      <div>
                        <ul className="divide-y divide-blush-100">
                          {order.items.map((line) => (
                            <li key={line.id} className="flex items-center gap-3 py-2.5">
                              <LineThumb name={line.name} imageUrl={line.imageUrl} categorySlug={line.categorySlug} />
                              <span className="min-w-0 flex-1">{line.quantity}× {line.name}</span>
                              <span className="font-medium text-price">{formatBRL(line.lineTotalCents)}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3 text-right text-lg font-semibold text-price">Total {formatBRL(order.totalCents)}</p>
                      </div>
                      <div className="rounded-2xl bg-blush-50 p-4">
                        <p className="font-medium text-ink-900">{order.customerName}</p>
                        <p className="mt-1 text-ink-500">{order.customerEmail || 'Compra sem conta'}</p>
                        <p className="text-ink-500">{order.customerPhone}</p>
                        <p className="mt-3 text-ink-700">
                          {order.address.street}, {order.address.number}
                          <br />
                          {order.address.neighborhood} · {order.address.city}/{order.address.state}
                          <br />
                          {order.address.postalCode}
                        </p>
                        <p className="mt-3 text-ink-500">Pagamento: {paymentMethodLabel(order.paymentMethod, order.creditInstallments, order.creditInterestCents) || 'ainda não informado'}</p>
                        {order.creditInstallments && <p className="text-ink-700">{installmentLabel(order.creditInstallments, order.totalCents)}</p>}
                        <p className="text-ink-500">Situação: {orderStatusLabel[order.orderStatus] ?? order.orderStatus}</p>
                        {order.reservationExpiredAt ? <p className="mt-1 text-sm text-ink-700">Reserva expirada em {reservationDeadline(order.reservationExpiredAt)}. Estoque liberado.</p>
                          : order.reservationExpiresAt && order.orderStatus === 'AWAITING_PAYMENT' ?
                            <p className="mt-1 text-sm text-ink-700">Reserva até {reservationDeadline(order.reservationExpiresAt)}</p> : null}
                        {orderNextAction[order.orderStatus] && (
                          <button type="button" className="btn-cart mt-4" disabled={advancing || cancelling === order.id} onClick={() => void advance(order)}>
                            {advancing ? 'Atualizando…' : orderNextAction[order.orderStatus]}
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-secondary-button mt-4 w-full"
                          onClick={() => {
                            const opened = printOrder(order);
                            if (!opened) setError('O navegador bloqueou a impressão. Permita janelas deste site e tente de novo.');
                          }}
                        >
                          Imprimir pedido
                        </button>
                        <p className="mt-2 text-xs text-ink-500">Na janela do Windows, escolha a MobilePrinter MPT-2. O papel é de 58 mm.</p>
                        {order.orderStatus !== 'CANCELLED' ? (
                          <button type="button" className="mt-4 text-sm text-magenta-700 disabled:opacity-60" disabled={advancing || cancelling === order.id} onClick={() => void cancel(order.id)}>
                            {cancelling === order.id ? 'Cancelando…' : 'Cancelar e devolver o estoque'}
                          </button>
                        ) : null}
                        {error ? <div className="mt-3"><Notice>{error}</Notice></div> : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
        {orders.data && list.length === 0 && (
          <section className="rounded-xl border border-blush-200 bg-white p-6">
            <h2 className="font-semibold">{status !== 'ALL' || query || startDate || endDate ? 'Nenhum pedido neste filtro' : 'Nenhum pedido recebido'}</h2>
            {(status !== 'ALL' || query || startDate || endDate) && <button type="button" className="text-link mt-3" onClick={() => {
              filterStatus('ALL'); setSearchInput(''); setQuery(''); setStartDate(''); setEndDate('');
            }}>Limpar filtros</button>}
          </section>
        )}
      </div>
      <Pagination page={page} pageCount={orders.data?.meta?.pageCount ?? 1} onPage={(next) => { setPage(next); window.scrollTo({ top: 0, behavior: 'instant' }); }} />
    </div>
  );
}

function StatusChip({ status, label }: { status: string; label: string }) {
  const tones: Record<string, string> = {
    CONFIRMED: 'bg-sky-50 text-sky-700',
    AWAITING_PAYMENT: 'bg-amber-50 text-amber-800',
    PAID_AWAITING_PROCESSING: 'bg-amber-50 text-amber-800',
    PROCESSING: 'bg-violet-50 text-violet-700',
    SHIPPED: 'bg-indigo-50 text-indigo-700',
    DELIVERED: 'bg-emerald-50 text-emerald-700',
    CANCELLED: 'bg-zinc-100 text-zinc-600',
  };
  const tone = tones[status] ?? 'bg-amber-50 text-amber-800';
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase ${tone}`}>{label}</span>;
}
