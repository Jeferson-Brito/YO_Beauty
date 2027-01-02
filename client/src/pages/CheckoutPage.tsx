import { useToastFeedback, notify } from '../components/feedback/Toast';
import { isOrderAwaitingPayment, reservationDeadline } from '../utils/order-status';
import { OrderProgress } from '../components/orders/OrderProgress';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LineThumb } from '../components/catalog/LineThumb';
import { useHome, useShop } from '../context/ShopContext';
import { useCartQuote } from './CartPage';
import { ApiError, apiGet, apiSend } from '../services/api';
import { track } from '../services/analytics';
import type { DataResponse } from '../types/catalog';
import { formatCep, formatPostalCode, lookupCep } from '../utils/cep';
import { formatBRL } from '../utils/money';
import { DEFAULT_STORE_WHATSAPP, enabledPaymentMethods, installmentLabel, orderWhatsappHref, paymentMethodLabel, showWhatsapp, type PaymentMethodId } from '../utils/order-whatsapp';

const states = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

type StoreOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  address: {
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  };
  subtotalCents: number;
  shippingCostCents: number;
  totalCents: number;
  paymentMethod: string;
  creditInstallments?: number | null;
  creditInterestCents?: number;
  orderStatus: string;
  reservationExpiresAt?: string | null;
  reservationExpiredAt?: string | null;
  createdAt: string;
  items: {
    id: string;
    name: string;
    sku: string;
    slug?: string;
    categorySlug?: string;
    imageUrl?: string | null;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
};

export function CheckoutPage() {
  const { user, authLoading, cart, clearCart, cartLoading, cartError, retryCart } = useShop();
  const quote = useCartQuote();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const home = useHome();
  const [error, setError] = useState('');
  useToastFeedback(error, 'warning');
  const [pending, setPending] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId | ''>('');
  const [creditInstallments, setCreditInstallments] = useState(1);
  const [cepStatus, setCepStatus] = useState('');
  const checkoutTracked = useRef(false);
  const cepRequest = useRef(0);
  const numberRef = useRef<HTMLInputElement>(null);
  const quotedReady = Boolean(quote.data?.data.ready);
  useEffect(() => {
    if (!quotedReady || checkoutTracked.current) return;
    checkoutTracked.current = true;
    track('begin_checkout', { path: '/checkout' });
  }, [quotedReady]);
  const [form, setForm] = useState({
    recipientName: '',
    phone: '',
    postalCode: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: 'PE',
  });

  useEffect(() => {
    if (!user?.name) return;
    setForm((current) => (current.recipientName ? current : { ...current, recipientName: user.name }));
  }, [user]);

  if (authLoading || cartLoading) return <main className="store-wrap py-16" role="status">Carregando carrinho…</main>;
  if (cartError) return <main className="store-wrap py-12"><p role="alert">{cartError}</p><button type="button" className="page-button mt-4" onClick={retryCart}>Tentar novamente</button></main>;
  if (cart.length === 0) {
    return (
      <main className="store-wrap py-16">
        <p>Seu carrinho está vazio. <Link to="/produtos" className="text-link">Ver produtos</Link></p>
      </main>
    );
  }
  const quoted = quote.data?.data;
  const maxInstallments = home.data?.data.store.creditMaxInstallments ?? 3;
  const interestBps = home.data?.data.store.creditInterestBps ?? 0;
  const selectedInstallments = Math.min(creditInstallments, maxInstallments);
  const baseTotal = quoted?.totalCents ?? 0;
  const interestFor = (count: number) => count > 1 ? Math.round(baseTotal * interestBps / 10_000) : 0;
  const interest = paymentMethod === 'credit' ? interestFor(selectedInstallments) : 0;

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function onCep(value: string) {
    const formatted = formatCep(value);
    update('postalCode', formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length < 8) {
      setCepStatus('');
      return;
    }
    const request = ++cepRequest.current;
    setCepStatus('Buscando endereço...');
    void lookupCep(digits)
      .then((found) => {
        if (request !== cepRequest.current) return;
        if (!found) {
          setCepStatus('CEP não encontrado. Confira os números.');
          return;
        }
        setForm((current) => {
          if (!current.number) queueMicrotask(() => numberRef.current?.focus());
          return {
            ...current,
            postalCode: formatted,
            street: found.street || current.street,
            neighborhood: found.neighborhood || current.neighborhood,
            city: found.city || current.city,
          state: states.includes(found.state) ? found.state : current.state,
        };
        });
        setCepStatus(found.street ? 'Endereço preenchido. Informe o número.' : 'Cidade preenchida. Complete a rua e o número.');
      })
      .catch(() => {
        if (request !== cepRequest.current) return;
        setCepStatus('Não foi possível consultar o CEP agora. Você pode preencher o endereço.');
      });
  }

  async function confirm() {
    if (pending || !quoted?.ready) return;
    if (!paymentMethod) {
      setError('Escolha a forma de pagamento.');
      return;
    }
    const popup = window.open('about:blank', '_blank');
    setError('');
    setPending(true);
    try {
      const response = await apiSend<DataResponse<StoreOrder>>('/api/orders', 'POST', {
        items: cart.map((line) => ({ productId: line.productId ?? line.id, selection: line.selection, quantity: line.quantity })),
        phone: form.phone,
        paymentMethod,
        expectedTotalCents: baseTotal + interest,
        ...(paymentMethod === 'credit' ? { creditInstallments: selectedInstallments, expectedCreditTotalCents: baseTotal + interest } : {}),
        address: {
          recipientName: form.recipientName,
          postalCode: form.postalCode,
          street: form.street,
          number: form.number,
          complement: form.complement,
          neighborhood: form.neighborhood,
          city: form.city,
          state: form.state,
        },
      });
      const href = orderWhatsappHref(
        response.data,
        home.data?.data.store.whatsappNumber || DEFAULT_STORE_WHATSAPP,
        home.data?.data.store.freeShippingThresholdCents ?? 0,
      );
      showWhatsapp(popup, href);
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      clearCart();
      notify('Pedido registrado.');
      navigate(`/pedido/${response.data.id}`);
    } catch (caught) {
      popup?.close();
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível registrar o pedido.');
      void home.refetch();
      void quote.refetch();
    } finally {
      setPending(false);
    }
  }

  const photos = new Map(cart.map((line) => [line.id, line.imageUrl]));

  return (
    <main className="store-wrap grid items-start gap-8 py-8 sm:py-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
      <h1 className="type-title lg:col-span-2">Finalizar pedido</h1>
      <form id="checkout-delivery" onSubmit={event => { event.preventDefault(); void confirm(); }} className="rounded-2xl border border-blush-200 bg-white p-4 sm:p-6">
        <h2 className="type-section">Entrega</h2>
        <div className="mt-3 rounded-xl border border-blush-200 bg-blush-50 p-3 lg:hidden" aria-live="polite">
          <div className="flex flex-wrap justify-between gap-x-3 text-sm font-semibold">
            <span>Subtotal dos produtos</span>
            <span>{formatBRL(quoted?.subtotalCents ?? cart.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0))}</span>
          </div>
          <p className="mt-1 text-xs text-ink-700">{quoted?.shippingLabel || 'Frete a confirmar'}</p>
        </div>
        {!user && (
          <div className="my-4 rounded-2xl bg-blush-50 p-4 text-sm leading-6 text-ink-700">
            <p>Você pode comprar como visitante e gerar um link para acompanhar o pedido. <Link className="text-link underline" to="/login?next=/checkout">Entrar na conta</Link></p>
          </div>
        )}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">Quem recebe<input className="field mt-1" autoComplete="name" required minLength={2} value={form.recipientName} onChange={(event) => update('recipientName', event.target.value)} /></label>
          <label className="text-sm">Telefone<input className="field mt-1" type="tel" inputMode="tel" autoComplete="tel" required minLength={8} placeholder="(00) 00000-0000" value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          <label className="text-sm">CEP
            <input
              className="field mt-1"
              inputMode="numeric"
              autoComplete="postal-code"
              required
              pattern="[0-9]{5}-?[0-9]{3}"
              value={form.postalCode}
              onChange={(event) => onCep(event.target.value)}
              placeholder="00000-000"
              aria-describedby={cepStatus ? 'cep-status' : undefined}
            />
          </label>
          {cepStatus ? <p id="cep-status" className="text-sm text-magenta-700 sm:col-span-2" aria-live="polite">{cepStatus}</p> : null}
          <label className="text-sm sm:col-span-2">Rua<input className="field mt-1" required minLength={2} autoComplete="address-line1" value={form.street} onChange={(event) => update('street', event.target.value)} /></label>
          <label className="text-sm">Número<input ref={numberRef} className="field mt-1" required value={form.number} onChange={(event) => update('number', event.target.value)} /></label>
          <label className="text-sm">Complemento<input className="field mt-1" value={form.complement} onChange={(event) => update('complement', event.target.value)} /></label>
          <label className="text-sm">Bairro<input className="field mt-1" required minLength={2} value={form.neighborhood} onChange={(event) => update('neighborhood', event.target.value)} /></label>
          <label className="text-sm">Cidade<input className="field mt-1" required minLength={2} autoComplete="address-level2" value={form.city} onChange={(event) => update('city', event.target.value)} /></label>
          <label className="text-sm">UF
            <select className="field mt-1 rounded-2xl bg-white" value={form.state} onChange={(event) => update('state', event.target.value)}>
              {states.map((state) => <option key={state}>{state}</option>)}
            </select>
          </label>
        </div>
        <fieldset className="mt-6">
          <legend className="text-sm font-medium">Forma de pagamento</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {enabledPaymentMethods(home.data?.data.store.paymentMethods).map((method) => (
              <label
                key={method.id}
                className={`cursor-pointer rounded-full border px-4 py-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${paymentMethod === method.id ? 'border-magenta-700 bg-magenta-700 text-white' : 'border-blush-200 bg-white text-ink-700 hover:border-magenta-400'}`}
              >
                <input
                  className="sr-only"
                  type="radio"
                  required
                  name="payment-method"
                  value={method.id}
                  checked={paymentMethod === method.id}
                  onChange={() => { setPaymentMethod(method.id); setCreditInstallments(1); }}
                />
                {method.label}
              </label>
            ))}
          </div>
        </fieldset>
        {paymentMethod === 'credit' && (
          <label className="mt-4 block max-w-xs text-sm">Parcelas do cartão de crédito
            <select className="field mt-1" value={selectedInstallments} onChange={event => setCreditInstallments(Number(event.target.value))}>
              {Array.from({ length: maxInstallments }, (_, index) => {
                const count = index + 1;
                return <option key={count} value={count}>{quoted ? installmentLabel(count, baseTotal + interestFor(count)) : `${count}x`}</option>;
              })}
            </select>
          </label>
        )}
      </form>
      <aside className="h-fit rounded-2xl border border-blush-200 bg-white p-5 lg:sticky lg:top-[var(--store-header-offset,196px)]">
        <h2 className="type-section">Resumo do pedido</h2>
        <ul className="mt-4 space-y-3">
          {quoted?.lines.map((line) => (
            <li key={line.lineId} className="flex items-center gap-3">
              <LineThumb
                name={line.name}
                slug={line.slug}
                categorySlug={line.categorySlug}
                imageUrl={line.imageUrl || photos.get(line.lineId)}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-words">{line.quantity}× {line.name}</p>
                <p className="text-sm text-price">{formatBRL(line.lineTotalCents)}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-500">{quoted?.shippingLabel}</p>
        {interest > 0 && <p className="mt-2 text-sm">Juros do parcelamento {formatBRL(interest)}</p>}
        <p className="mt-2 text-lg font-semibold text-price">Total {quoted ? formatBRL(baseTotal + interest) : '…'}</p>
        {paymentMethod && <p className="mt-2 text-sm">{paymentMethodLabel(paymentMethod, selectedInstallments, interest)}</p>}
        <p className="mt-3 text-sm text-ink-700">Após registrar o pedido, combine o pagamento com a loja pelo WhatsApp.</p>
        <button type="submit" form="checkout-delivery" className="btn-cart mt-4" disabled={pending || !quoted?.ready}>
          {pending ? 'Registrando pedido...' : 'Confirmar e abrir WhatsApp'}
        </button>
      </aside>
    </main>
  );
}

export function OrderPage() {
  const { user, authLoading } = useShop();
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [trackingLink, setTrackingLink] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  useToastFeedback(cancelError, 'warning');
  const home = useHome();
  const order = useQuery({
    queryKey: ['order', id, user?.id ?? 'guest'],
    gcTime: 0,
    enabled: !authLoading && Boolean(id),
    queryFn: () => apiGet<DataResponse<StoreOrder>>(`/api/orders/${id}`),
    refetchInterval: query => query.state.data?.data.orderStatus === 'AWAITING_PAYMENT' ? 15_000 : false,
  });
  const data = order.data?.data;
  if (authLoading || order.isLoading) return <main className="store-wrap py-16" role="status">Carregando pedido…</main>;
  if (!data) {
    const inaccessible = order.error instanceof ApiError && [401, 404].includes(order.error.status);
    return (
      <main className="store-wrap py-16">
        <h1 className="type-title">{inaccessible ? 'Pedido não encontrado' : 'Não foi possível carregar o pedido'}</h1>
        {inaccessible ? <Link to="/pedidos" className="page-button mt-4 inline-flex">Ver meus pedidos</Link>
          : <button type="button" className="page-button mt-4" onClick={() => void order.refetch()}>Tentar novamente</button>}
      </main>
    );
  }

  const address = data.address;
  const postal = formatPostalCode(address.postalCode);
  const whatsapp = orderWhatsappHref(
    data,
    home.data?.data.store.whatsappNumber || DEFAULT_STORE_WHATSAPP,
    home.data?.data.store.freeShippingThresholdCents ?? 0,
  );
  const method = paymentMethodLabel(data.paymentMethod, data.creditInstallments, data.creditInterestCents);
  const awaitingPayment = isOrderAwaitingPayment(data.orderStatus);
  const currentTrackingLink = trackingLink.includes(`/acompanhar-pedido/${data.id}#`) ? trackingLink : '';

  async function createTrackingLink(orderId: string) {
    setCreatingLink(true);
    try {
      const response = await apiSend<DataResponse<{ token: string }>>(`/api/orders/${orderId}/tracking-link`, 'POST');
      setTrackingLink(`${window.location.origin}/acompanhar-pedido/${orderId}#${response.data.token}`);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Não foi possível gerar o link.', 'warning');
    } finally {
      setCreatingLink(false);
    }
  }

  return (
    <main className="store-wrap max-w-3xl py-8 sm:py-10">
      <h1 className="type-title">{data.reservationExpiredAt ? 'Reserva expirada' : data.orderStatus === 'CANCELLED' ? 'Pedido cancelado' : 'Acompanhe seu pedido'}</h1>
      <div className="mt-6 rounded-3xl border border-blush-200 bg-white p-4 sm:p-6">
        <p className="text-ink-700">Número {data.orderNumber}</p>
        <OrderProgress status={data.orderStatus} />
        {awaitingPayment ? (
          <>
            {!data.reservationExpiresAt && <p className="mt-4 text-sm text-ink-700">Combine o pagamento com a loja.</p>}
            {data.reservationExpiresAt && <p className="mt-2 text-sm text-ink-700">Itens reservados até {reservationDeadline(data.reservationExpiresAt)}. A loja precisa confirmar o pagamento até esse horário.</p>}
            {whatsapp ? <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-cart mt-4 inline-flex w-full gap-2 sm:w-auto">Abrir pedido no WhatsApp</a> : <p className="mt-4 text-sm text-ink-500">O pedido foi registrado. A loja entrará em contato para combinar o pagamento.</p>}
          </>
        ) : data.orderStatus === 'CANCELLED' ? <p className="mt-4 text-sm text-ink-700">{data.reservationExpiredAt
          ? 'O prazo passou sem confirmação de pagamento. Os itens voltaram ao estoque.'
          : 'Este pedido foi cancelado.'}</p> : null}
        {!user && (
          <section className="mt-5 border-t border-blush-100 pt-4" aria-label="Link privado para acompanhamento">
            <p className="text-sm text-ink-700">Guarde um link privado para acompanhar este pedido em outro dispositivo. Gerar um novo link invalida o anterior.</p>
            {currentTrackingLink ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input className="field min-w-0 flex-1" readOnly aria-label="Link privado do pedido" value={currentTrackingLink} onFocus={event => event.currentTarget.select()} />
                <button className="page-button" type="button" onClick={async () => {
                  try { await navigator.clipboard.writeText(currentTrackingLink); notify('Link copiado.'); }
                  catch { notify('Selecione e copie o link no campo ao lado.', 'info'); }
                }}>Copiar link</button>
              </div>
            ) : <button className="page-button mt-3" type="button" disabled={creatingLink} onClick={() => void createTrackingLink(data.id)}>{creatingLink ? 'Gerando…' : 'Gerar link de acompanhamento'}</button>}
          </section>
        )}
        <ul className="mt-6 space-y-3">
          {data.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 border-t border-blush-100 pt-3 first:border-t-0 first:pt-0">
              <LineThumb name={item.name} slug={item.slug} categorySlug={item.categorySlug} imageUrl={item.imageUrl} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-words">{item.quantity}× {item.name}</p>
                <p className="text-sm text-ink-500">{formatBRL(item.unitPriceCents)} cada</p>
                {data.orderStatus !== 'CANCELLED' && item.slug && (
                  <Link to={`/produto/${item.slug}#avaliacoes`} className="text-link inline-flex min-h-11 items-center text-sm">Avaliar produto</Link>
                )}
              </div>
              <p className="shrink-0 font-semibold text-price">{formatBRL(item.lineTotalCents)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-right text-lg font-semibold text-price">Total {formatBRL(data.totalCents)}</p>
        <div className="mt-5 rounded-2xl bg-blush-50 p-4 text-sm text-ink-700">
          <p className="font-medium text-ink-900">Entrega para {data.customerName}</p>
          <p className="mt-1">
            {address.street?.trim()}, {address.number?.trim()}
            {address.complement?.trim() ? ` — ${address.complement.trim()}` : ''}
          </p>
          <p>{address.neighborhood?.trim()} — {address.city?.trim()}/{address.state?.trim()}</p>
          {postal ? <p>CEP {postal}</p> : null}
          {data.customerPhone ? <p>{data.customerPhone}</p> : null}
          {method ? <p className="mt-2">Pagamento escolhido: {method}</p> : null}
          {data.creditInstallments && <p>{installmentLabel(data.creditInstallments, data.totalCents)}</p>}
        </div>
        {awaitingPayment ? <div className="mt-6 border-t border-blush-100 pt-5">
          {confirmCancel ? <div><p className="text-sm text-ink-700">Deseja cancelar este pedido? Os itens serão devolvidos ao estoque.</p><div className="mt-3 flex flex-wrap gap-3"><button type="button" className="page-button" disabled={cancelling} onClick={async () => {
            setCancelling(true); setCancelError('');
            try {
              await apiSend(`/api/orders/${id}/cancel`, 'POST');
              await Promise.all([queryClient.invalidateQueries({ queryKey: ['order', id] }), queryClient.invalidateQueries({ queryKey: ['my-orders'] }), queryClient.invalidateQueries({ queryKey: ['admin'] }), queryClient.invalidateQueries({ queryKey: ['home'] }), queryClient.invalidateQueries({ queryKey: ['products'] })]);
              setConfirmCancel(false);
              notify('Pedido cancelado.');
            } catch (error) { setCancelError(error instanceof ApiError ? error.message : 'Não foi possível cancelar o pedido.'); }
            finally { setCancelling(false); }
          }}>{cancelling ? 'Cancelando...' : 'Confirmar cancelamento'}</button><button type="button" className="text-link text-sm" disabled={cancelling} onClick={() => setConfirmCancel(false)}>Manter pedido</button></div></div> : <button type="button" className="text-link text-sm" onClick={() => setConfirmCancel(true)}>Cancelar pedido</button>}
          {cancelError ? <p role="alert" className="mt-3 text-sm text-magenta-700">{cancelError}</p> : null}
        </div> : null}
        <Link to="/pedidos" className="text-link mt-4 inline-block text-sm">Ver meus pedidos</Link>
      </div>
    </main>
  );
}

export function useMyOrders(allowGuest = false) {
  const { user, authLoading } = useShop();
  return useQuery({
    queryKey: ['my-orders', user?.id],
    enabled: !authLoading && (allowGuest || Boolean(user)),
    gcTime: 0,
    queryFn: () => apiGet<DataResponse<StoreOrder[]>>('/api/orders'),
  });
}
