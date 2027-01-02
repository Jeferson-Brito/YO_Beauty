import { ChevronRight, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, apiGet } from '../../services/api';
import { formatBRL } from '../../utils/money';
import { Notice, Panel, PageHeader } from './ui';

type Rank = { name: string; quantity: number; revenueCents: number; sku?: string; productId?: string | null };
type StockItem = { id: string; name: string; sku: string; stockQuantity: number };
type Dashboard = {
  period: { start: string; end: string; previousStart: string; previousEnd: string; timeZone: string };
  operations: { pending: number; expiring: number; preparing: number; shipping: number };
  summary: {
    revenueCents: number;
    paidCents: number;
    paidCount: number;
    pendingCents: number;
    pendingCount: number;
    revenueChange: number | null;
    confirmedOrders: number;
    averageTicketCents: number;
    ticketChange: number | null;
    createdOrders: number;
    cancelled: number;
    processing: number;
    registeredCustomers: number;
    newCustomers: number;
    buyers: number;
    recurringCustomers: number;
    recurringInPeriod: number;
    visitors: number;
    sessions: number;
    pageViews: number;
  };
  series: { date: string; revenueCents: number; confirmedOrders: number }[];
  productsByQuantity: Rank[];
  productsByRevenue: Rank[];
  categories: Rank[];
  loyalty: {
    segments: Record<string, number>;
    averageDaysBetweenPurchases: number | null;
  };
  stock: { low: StockItem[]; out: StockItem[] };
};

const periods = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['last_7_days', 'Últimos 7 dias'],
  ['last_30_days', 'Últimos 30 dias'],
  ['current_week', 'Semana atual'],
  ['previous_week', 'Semana anterior'],
  ['current_month', 'Mês atual'],
  ['previous_month', 'Mês anterior'],
  ['last_3_months', 'Últimos 3 meses'],
  ['last_6_months', 'Últimos 6 meses'],
  ['last_12_months', 'Últimos 12 meses'],
  ['custom', 'Personalizado'],
] as const;

const segmentLabel: Record<string, string> = {
  NEW: 'Novo',
  FIRST_PURCHASE: 'Primeira compra',
  RECURRING: 'Recorrente',
  VIP: 'VIP',
  INACTIVE: 'Inativo',
};

function changeLabel(value: number | null) {
  if (value == null) return 'Sem base para comparação';
  const formatted = `${value > 0 ? '+' : ''}${value.toFixed(1).replace('.', ',')}%`;
  return formatted;
}

function dateRange(start: string, end: string, timeZone: string) {
  const format = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone });
  const first = format.format(new Date(start));
  const last = format.format(new Date(new Date(end).getTime() - 1));
  return first === last ? first : `${first} a ${last}`;
}

export function DashboardPage() {
  const [preset, setPreset] = useState<(typeof periods)[number][0]>('last_30_days');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exportError, setExportError] = useState('');
  const query = new URLSearchParams({ preset });
  const invalidDates = preset === 'custom' && Boolean(startDate && endDate && startDate > endDate);
  if (preset === 'custom' && startDate && endDate && !invalidDates) {
    query.set('startDate', startDate);
    query.set('endDate', endDate);
  }
  const report = useQuery({
    queryKey: ['admin', 'dashboard', query.toString()],
    enabled: preset !== 'custom' || Boolean(startDate && endDate && !invalidDates),
    queryFn: () => apiGet<{ data: Dashboard }>(`/api/admin/dashboard?${query.toString()}`),
  });
  const data = report.data?.data;

  async function download() {
    setExportError('');
    try {
      const response = await fetch(`/api/admin/dashboard.csv?${query.toString()}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Falha ao exportar.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'yo-beauty-indicadores.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(error instanceof ApiError ? error.message : 'Não foi possível exportar o CSV.');
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Indicadores" />
      <div className="admin-filter-bar space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm sm:flex-none">
            Período
            <select className="field mt-1 rounded-2xl bg-white" value={preset} onChange={(event) => setPreset(event.target.value as (typeof periods)[number][0])}>
              {periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {preset === 'custom' ? (
            <>
              <div className="order-last grid w-full grid-cols-2 gap-2 sm:order-none sm:w-auto">
                <label className="min-w-0 text-sm">Início<input type="date" className="field mt-1 w-full" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} /></label>
                <label className="min-w-0 text-sm">Fim<input type="date" className="field mt-1 w-full" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label>
              </div>
            </>
          ) : null}
          <button type="button" className="admin-secondary-button" disabled={!data || report.isFetching} onClick={() => void download()}>
            <Download size={15} aria-hidden /> Exportar CSV
          </button>
        </div>
        {invalidDates && <p className="text-sm text-magenta-700" role="alert">A data final precisa ser igual ou posterior à inicial.</p>}
        {data && <div className="text-sm text-ink-700">
          <p className="font-semibold">{dateRange(data.period.start, data.period.end, data.period.timeZone)}</p>
          <p className="mt-1">Comparação com {dateRange(data.period.previousStart, data.period.previousEnd, data.period.timeZone)}</p>
        </div>}
      </div>
      {exportError ? <Notice>{exportError}</Notice> : null}
      {report.isError ? <div><Notice>{report.error instanceof ApiError ? report.error.message : 'Não foi possível carregar os indicadores.'}</Notice><button type="button" className="admin-secondary-button mt-2" onClick={() => void report.refetch()}>Tentar novamente</button></div> : null}
      {data ? <Report data={data} /> : !report.isError && !invalidDates ? <p role="status" className="rounded-xl bg-white p-4 text-sm text-ink-700">{preset === 'custom' && (!startDate || !endDate) ? 'Selecione a data inicial e a final.' : 'Carregando indicadores…'}</p> : null}
    </div>
  );
}

function Report({ data }: { data: Dashboard }) {
  const { summary, operations } = data;
  const tasks = [
    { label: 'Aguardando pagamento', count: operations.pending, query: 'status=AWAITING_PAYMENT' },
    { label: 'Reservas vencem em 24 h', count: operations.expiring, query: 'expiring=true' },
    { label: 'A separar', count: operations.preparing, query: 'status=PAID_AWAITING_PROCESSING' },
    { label: 'Em preparação', count: operations.shipping, query: 'status=PROCESSING' },
  ];
  return (
    <>
      <Panel title="Precisa de atenção" extra={<span className="text-xs text-ink-500">Agora</span>}>
        <nav aria-label="Pendências da loja" className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {tasks.map(task => (
            <Link key={task.query} to={`/admin/pedidos?${task.query}`} className="flex min-h-16 min-w-0 items-center justify-between gap-2 rounded-xl border border-blush-200 px-3 py-2 hover:bg-blush-50 focus-visible:outline-2 focus-visible:outline-magenta-700">
              <span className="min-w-0"><strong className="block text-lg tabular-nums">{task.count}</strong><span className="text-sm leading-4">{task.label}</span></span>
              <ChevronRight size={16} className="shrink-0 text-magenta-700" aria-hidden />
            </Link>
          ))}
        </nav>
      </Panel>
      <Panel title="Resumo do período">
        <p className="mb-4 text-sm text-ink-700">Pedidos criados nas datas selecionadas, com a situação do pagamento atualizada.</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-4 xl:grid-cols-4">
          <Card title="Pagamentos confirmados" value={formatBRL(summary.paidCents)} detail={`${summary.paidCount} pedido(s)`} />
          <Card title="Valor pendente" value={formatBRL(summary.pendingCents)} detail={`${summary.pendingCount} pedido(s)`} />
          <Card title="Valor dos pedidos" value={formatBRL(summary.revenueCents)} detail={`Sem cancelados · ${changeLabel(summary.revenueChange)}`} />
          <Card title="Ticket médio por pedido" value={formatBRL(summary.averageTicketCents)} detail={changeLabel(summary.ticketChange)} />
        </dl>
      </Panel>
      <Panel title="Evolução dos pedidos">
        {summary.confirmedOrders > 0 ? <OrderChart series={data.series} /> : <p className="text-sm text-ink-700">
          {summary.cancelled > 0
            ? `Nenhum pedido ativo. ${summary.cancelled} ${summary.cancelled === 1 ? 'pedido cancelado' : 'pedidos cancelados'} no período.`
            : 'Nenhum pedido registrado no período.'}
        </p>}
      </Panel>
      <StockAlerts stock={data.stock} />
      {summary.confirmedOrders > 0 && <Rankings data={data} />}
      <Panel title="Detalhes do período">
        <DetailGroup title="Pedidos" rows={[
          ['Criados', summary.createdOrders], ['Ativos', summary.confirmedOrders],
          ['Cancelados', summary.cancelled], ['Em preparação', summary.processing],
        ]} />
        <DetailGroup title="Clientes e fidelização" rows={[
          ['Cadastrados', summary.registeredCustomers], ['Novos no período', summary.newCustomers],
          ['Com pedido no período', summary.buyers], ['Recorrentes no período', summary.recurringInPeriod],
          ...Object.entries(data.loyalty.segments).map(([segment, count]) => [segmentLabel[segment] ?? segment, count] as const),
          ['Tempo médio entre compras', data.loyalty.averageDaysBetweenPurchases == null
            ? 'Sem histórico suficiente' : data.loyalty.averageDaysBetweenPurchases.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' dias'],
        ]} />
        <DetailGroup title="Visitas" rows={[
          ['Visitantes', summary.visitors], ['Sessões', summary.sessions], ['Visualizações', summary.pageViews],
        ]} note="As visitas são medidas com consentimento." />
      </Panel>
    </>
  );
}

function Card({ title, value, detail }: { title: string; value: string; detail: string }) {
  return <div className="min-w-0 border-t border-blush-200 pt-3">
    <dt className="text-sm text-ink-700">{title}</dt>
    <dd className="mt-1 break-words text-lg font-semibold tabular-nums sm:text-2xl">{value}</dd>
    <dd className="mt-1 text-xs text-ink-500">{detail}</dd>
  </div>;
}

function OrderChart({ series }: { series: Dashboard['series'] }) {
  const [metric, setMetric] = useState<'revenueCents' | 'confirmedOrders'>('revenueCents');
  const [selected, setSelected] = useState('');
  if (!series.some(row => row.confirmedOrders > 0)) return <p className="text-sm text-ink-500">Nenhum pedido ativo neste período.</p>;
  const size = Math.max(1, Math.ceil(series.length / 7));
  const shortDate = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const formatValue = (value: number) => metric === 'revenueCents' ? formatBRL(value) : `${value} ${value === 1 ? 'pedido' : 'pedidos'}`;
  const buckets = Array.from({ length: Math.ceil(series.length / size) }, (_, index) => {
    const rows = series.slice(index * size, (index + 1) * size);
    const start = rows[0].date;
    const end = rows.at(-1)!.date;
    return { start, end, value: rows.reduce((sum, row) => sum + row[metric], 0) };
  });
  const peak = Math.max(1, ...buckets.map(bucket => bucket.value));
  const current = buckets.find(bucket => bucket.start === selected) ?? buckets.at(-1)!;
  const title = (bucket: typeof current) => bucket.start === bucket.end ? shortDate(bucket.start) : `${shortDate(bucket.start)} a ${shortDate(bucket.end)}`;
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Métrica do gráfico">
        <button type="button" className="admin-secondary-button min-h-11 aria-pressed:bg-blush-100" aria-pressed={metric === 'revenueCents'} onClick={() => setMetric('revenueCents')}>Valor</button>
        <button type="button" className="admin-secondary-button min-h-11 aria-pressed:bg-blush-100" aria-pressed={metric === 'confirmedOrders'} onClick={() => setMetric('confirmedOrders')}>Quantidade</button>
      </div>
      <p className="my-3 text-sm text-ink-700" role="status">{title(current)} · <strong>{formatValue(current.value)}</strong></p>
      <div className="flex h-32 gap-1 border-b border-blush-200" role="group" aria-label="Períodos do gráfico">
        {buckets.map(bucket => (
          <button key={bucket.start} type="button" className="flex min-w-0 flex-1 items-end justify-center rounded-t-md px-0.5 hover:bg-blush-50 focus-visible:outline-2 focus-visible:outline-magenta-700"
            aria-label={`${title(bucket)}, ${formatValue(bucket.value)}`} aria-pressed={current.start === bucket.start} onClick={() => setSelected(bucket.start)}>
            <span aria-hidden className={`w-full max-w-12 rounded-t-sm ${current.start === bucket.start ? 'bg-magenta-700' : 'bg-magenta-400'}`}
              style={{ height: `max(3px, ${(bucket.value / peak) * 100}%)` }} />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-xs text-ink-500"><span>{shortDate(series[0].date)}</span><span>{shortDate(series.at(-1)!.date)}</span></div>
    </div>
  );
}

function DetailGroup({ title, rows, note }: { title: string; rows: ReadonlyArray<readonly [string, string | number]>; note?: string }) {
  return (
    <details className="group border-t border-blush-200">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold marker:content-none">
        {title}<ChevronRight size={16} className="text-magenta-700 group-open:rotate-90" aria-hidden />
      </summary>
      <dl className="space-y-2 pb-3 text-sm">
        {rows.map(([label, value]) => <div key={label} className="grid grid-cols-[1fr_auto] gap-3">
          <dt className="text-ink-700">{label}</dt><dd className="max-w-40 text-right font-medium tabular-nums">{value}</dd>
        </div>)}
      </dl>
      {note && <p className="pb-3 text-xs text-ink-500">{note}</p>}
    </details>
  );
}

function StockAlerts({ stock }: { stock: Dashboard['stock'] }) {
  const items = [...stock.out, ...stock.low];
  return (
    <Panel title="Estoque que precisa de atenção" extra={<Link to="/admin/produtos" className="text-link text-sm">Ver produtos</Link>}>
      {items.length ? <ul className="divide-y divide-blush-200">
        {items.map(item => <li key={item.id}>
          <Link to={`/admin/produtos/${item.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2 hover:text-magenta-700">
            <span className="min-w-0 break-words text-sm font-medium">{item.name}<span className="block text-xs font-normal text-ink-500">{item.sku}</span></span>
            <span className={`shrink-0 text-right text-xs font-semibold ${item.stockQuantity ? 'text-ink-700' : 'text-magenta-700'}`}>
              {item.stockQuantity ? `${item.stockQuantity} em estoque` : 'Esgotado'}
            </span>
          </Link>
        </li>)}
      </ul> : <p className="text-sm text-ink-700">Nenhum produto com estoque baixo ou esgotado.</p>}
    </Panel>
  );
}

function Rankings({ data }: { data: Dashboard }) {
  const [mode, setMode] = useState<'quantity' | 'revenue' | 'category'>('quantity');
  const views = [
    { id: 'quantity', label: 'Por quantidade', rows: data.productsByQuantity },
    { id: 'revenue', label: 'Por valor', rows: data.productsByRevenue },
    { id: 'category', label: 'Categorias', rows: data.categories },
  ] as const;
  const rows = views.find(view => view.id === mode)!.rows;
  return (
    <Panel title="Desempenho do catálogo">
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Ordenar desempenho">
        {views.map(view => <button key={view.id} type="button" className="admin-secondary-button min-h-11 aria-pressed:bg-blush-100"
          aria-pressed={view.id === mode} onClick={() => setMode(view.id)}>{view.label}</button>)}
      </div>
      <ol className="divide-y divide-blush-200 text-sm">
        {rows.map((row, index) => <li key={row.productId ?? row.sku ?? row.name} className="flex items-center gap-3 py-3">
          <span className="text-xs tabular-nums text-ink-500" aria-hidden>{index + 1}.</span>
          <span className="min-w-0 flex-1 break-words">
            {row.productId ? <Link className="text-link" to={`/admin/produtos/${row.productId}`}>{row.name}</Link> : row.name}
            {row.sku && <span className="block text-xs text-ink-500">{row.sku}</span>}
          </span>
          <span className="shrink-0 text-right text-xs leading-5">
            <strong className="block font-semibold">{mode === 'quantity' ? `${row.quantity} un.` : formatBRL(row.revenueCents)}</strong>
            <span className="text-ink-500">{mode === 'quantity' ? formatBRL(row.revenueCents) : `${row.quantity} un.`}</span>
          </span>
        </li>)}
      </ol>
    </Panel>
  );
}
