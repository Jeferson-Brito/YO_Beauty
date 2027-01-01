import { useToastFeedback } from '../components/feedback/Toast';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ShoppingBag, Trash2, Truck, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LineThumb, QuantityStepper, stockLimitMessage } from '../components/catalog/LineThumb';
import { ProductCard } from '../components/catalog/ProductCard';
import { ProductListing, readProductSort, type ProductSort } from '../components/catalog/ProductListing';
import { useHome, useShop } from '../context/ShopContext';
import { apiGet, apiSend } from '../services/api';
import type { DataResponse, ListResponse, ProductCard as Product } from '../types/catalog';
import { formatBRL } from '../utils/money';
import { readPage } from '../components/catalog/Pagination';

type QuoteLine = {
  lineId: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  categorySlug?: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  availableQuantity: number | null;
  purchasable: boolean;
  message: string;
};

type Quote = {
  lines: QuoteLine[];
  subtotalCents: number;
  shippingCostCents: number;
  shippingLabel: string;
  freeShipping: boolean;
  totalCents: number;
  ready: boolean;
};

export function useCartQuote() {
  const { cart } = useShop();
  return useQuery({
    queryKey: ['quote', cart.map((line) => `${line.id}:${line.quantity}`).join('|')],
    enabled: cart.length > 0,
    queryFn: () =>
      apiSend<DataResponse<Quote>>('/api/checkout/quote', 'POST', {
        items: cart.map((line) => ({ productId: line.productId ?? line.id, selection: line.selection, quantity: line.quantity })),
      }),
  });
}

function itemCountLabel(count: number) {
  return count === 1 ? '1 item' : `${count} itens`;
}

export function CartPage() {
  const { cart, updateQuantity, removeFromCart, cartLoading, cartError, retryCart } = useShop();
  const home = useHome();
  const [limitNotice, setLimitNotice] = useState<{ id: string; text: string } | null>(null);
  useToastFeedback(limitNotice?.text, 'warning');
  const quote = useCartQuote();
  const quoted = quote.data?.data;
  const photos = new Map(cart.map((line) => [line.id, line.imageUrl]));
  const lines: QuoteLine[] = quoted?.lines ?? cart.map((line) => ({
    lineId: line.id,
    name: line.name,
    slug: line.slug,
    imageUrl: line.imageUrl,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    lineTotalCents: line.unitPriceCents * line.quantity,
    availableQuantity: null,
    purchasable: true,
    message: '',
  }));
  const total = quoted?.totalCents ?? cart.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
  const subtotal = quoted?.subtotalCents ?? total;
  const pieces = cart.reduce((sum, line) => sum + line.quantity, 0);
  const threshold = home.data?.data.store.freeShippingThresholdCents ?? 0;
  const remaining = Math.max(0, threshold - subtotal);
  const progress = threshold > 0 ? Math.min(100, Math.round((subtotal / threshold) * 100)) : 0;
  if (cartLoading) return <main className="store-wrap py-12" role="status">Sincronizando seu carrinho…</main>;
  if (cartError) return <main className="store-wrap py-12"><p role="alert">{cartError}</p><button type="button" className="page-button mt-4" onClick={retryCart}>Tentar novamente</button></main>;
  const suggestions = cart.length > 0 ? [] : uniqueSuggestions(home.data?.data.sections ?? []);

  return (
    <main className="store-wrap shopping-bag py-7 sm:py-10">
      <Link to="/produtos" className="text-link inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft size={16} />Continuar comprando</Link>
      <div className="bag-heading">
        <h1 className="type-title">Meu carrinho <small>{itemCountLabel(pieces)}</small></h1>
        {pieces > 0 && <ol aria-label="Etapas da compra">
          <li aria-current="step">Carrinho</li><li>Entrega</li><li>Confirmação</li>
        </ol>}
      </div>
      {cart.length === 0 ? (
        <>
          <section className="mt-8 rounded-[2rem] border border-blush-200 bg-blush-50 px-6 py-12 text-center sm:px-10">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white text-magenta-600 shadow-sm">
              <ShoppingBag size={28} aria-hidden />
            </span>
            <h2 className="type-product mt-5">Seu carrinho está vazio</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-500">
              Explore a loja e encontre seus próximos favoritos.
            </p>
            <Link to="/produtos" className="btn-cart mx-auto mt-6 max-w-xs">Ver produtos</Link>
          </section>
          {suggestions.length > 0 ? (
            <section className="mt-10">
              <h2 className="type-section">Você pode gostar</h2>
              <div className="mt-4 grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {suggestions.map((product) => <ProductCard key={product.id} product={product} />)}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <div className="bag-columns">
          <section aria-label="Produtos no carrinho" className="bag-products">
            <div className="bag-labels"><span>Produto</span><span>Quantidade</span><span>Subtotal</span></div>
            <ul>
              {lines.map((line) => {
                const selection = cart.find(item => item.id === line.lineId)?.selection ?? [];
                const suffix = selection.map(pair => pair.join(': ')).join(' · ');
                const title = suffix && line.name.endsWith(' — ' + suffix) ? line.name.slice(0, -suffix.length - 3) : line.name;
                return (
                <li key={line.lineId} className="bag-row">
                  <LineThumb
                    size="lg"
                    name={line.name}
                    slug={line.slug}
                    categorySlug={line.categorySlug}
                    imageUrl={line.imageUrl || photos.get(line.lineId)}
                  />
                  <div className="bag-info">
                    <Link to={`/produto/${line.slug}`} className="font-semibold hover:text-magenta-700">{title}</Link>
                    {!!selection.length && <div className="bag-options">{selection.map(([label, value]) => (
                      <span key={label}>{label}: <b>{value}</b></span>
                    ))}</div>}
                    <p className="mt-2 text-sm text-ink-500">{formatBRL(line.unitPriceCents)} cada</p>
                    {limitNotice?.id === line.lineId ? <p className="mt-2 text-xs text-magenta-700" aria-live="polite">{limitNotice.text}</p> : line.message ? <p className="mt-2 text-xs text-magenta-700">{line.message}</p> : null}
                  </div>
                  <div className="bag-quantity">
                      <QuantityStepper
                        name={line.name}
                        quantity={line.quantity}
                        max={line.availableQuantity}
                        onLimit={() => setLimitNotice({ id: line.lineId, text: stockLimitMessage(line.availableQuantity ?? 0) })}
                        onChange={(quantity) => {
                          if (limitNotice?.id === line.lineId) setLimitNotice(null);
                          updateQuantity(line.lineId, quantity);
                        }}
                      />
                  </div>
                  <div className="bag-price">
                    <strong>{formatBRL(line.lineTotalCents)}</strong>
                    <button type="button" aria-label={'Remover ' + line.name} onClick={() => removeFromCart(line.lineId)}>
                      <Trash2 size={15} aria-hidden /> Remover
                    </button>
                  </div>
                </li>
              );})}
            </ul>
          </section>
          <aside className="bag-summary lg:sticky lg:top-[var(--store-header-offset,196px)]">
            <h2 className="type-section">Resumo do pedido</h2>
            {threshold > 0 ? (
              <div className="mt-4 rounded-xl bg-blush-50 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-magenta-700"><Truck size={18} /> Frete grátis</div>
                <div className="h-1.5 overflow-hidden rounded-full bg-blush-100" aria-hidden>
                  <div className="h-full rounded-full bg-magenta-500" style={{ width: `${quoted?.freeShipping ? 100 : progress}%` }} />
                </div>
                <p className="mt-2 text-xs leading-5 text-ink-700">
                  {quoted?.freeShipping ? 'Você alcançou o frete grátis.' : `Faltam ${formatBRL(remaining)} para frete grátis.`}
                </p>
              </div>
            ) : null}
            <div className="mt-5 space-y-2 text-sm">
              <p className="flex justify-between gap-3"><span>Subtotal ({itemCountLabel(pieces)})</span><span>{formatBRL(subtotal)}</span></p>
              <p className="text-xs leading-5 text-ink-500">{quoted?.shippingLabel ?? 'Conferindo valores...'}</p>
            </div>
            <p className="mt-4 flex items-end justify-between gap-3 border-t border-blush-100 pt-4">
              <span className="text-sm text-ink-700">Total</span>
              <span className="text-xl font-semibold text-price">{formatBRL(total)}</span>
            </p>
            {quoted && !quoted.ready ? <p className="mt-3 text-sm text-magenta-700">Ajuste as quantidades para continuar.</p> : null}
            {quote.isError && (
              <button type="button" className="text-link mt-3 text-sm" onClick={() => quote.refetch()}>
                Não foi possível confirmar os preços. Tentar novamente
              </button>
            )}
            {quoted?.ready && !quote.isError ? (
              <Link to="/checkout" className="btn-cart mt-4">
                Finalizar compra <ArrowRight size={17} />
              </Link>
            ) : (
              <button type="button" disabled className="btn-cart mt-4">
                {quote.isPending ? 'Conferindo produtos…' : 'Finalizar compra'}
              </button>
            )}
            <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-ink-500"><MessageCircle size={16} className="mt-0.5 shrink-0" />O pagamento é combinado com a loja pelo WhatsApp após a confirmação.</p>
          </aside>
        </div>
      )}
    </main>
  );
}

function uniqueSuggestions(sections: { products: Product[] }[]) {
  const seen = new Set<string>();
  const items: Product[] = [];
  for (const section of sections) {
    for (const product of section.products) {
      if (seen.has(product.id) || !product.inStock) continue;
      seen.add(product.id);
      items.push(product);
      if (items.length === 6) return items;
    }
  }
  return items;
}

export function FavoritesPage() {
  const { favorites } = useShop();
  const [params, setParams] = useSearchParams();
  const page = readPage(params.get('page'));
  const category = params.get('category') ?? '';
  const sort = readProductSort(params.get('sort'));
  const products = useQuery({
    queryKey: ['products', 'favorites', favorites],
    queryFn: async () => {
      const batches = [];
      for (let index = 0; index < favorites.length; index += 48) {
        const ids = encodeURIComponent(favorites.slice(index, index + 48).join(','));
        batches.push(apiGet<ListResponse<Product>>(`/api/products?pageSize=48&sort=name&ids=${ids}`));
      }
      return { data: (await Promise.all(batches)).flatMap(result => result.data) };
    },
    enabled: favorites.length > 0,
  });
  const saved = (products.data?.data.filter((product) => favorites.includes(product.id)) ?? []).filter((product) => !category || product.categories.some((item) => item.slug === category));
  const ordered = [...saved].sort((left, right) => {
    if (sort === 'price_asc') return left.effectivePriceCents - right.effectivePriceCents;
    if (sort === 'price_desc') return right.effectivePriceCents - left.effectivePriceCents;
    if (sort === 'recent') return favorites.indexOf(right.id) - favorites.indexOf(left.id);
    return left.name.localeCompare(right.name, 'pt');
  });

  function update(next: { category?: string; sort?: ProductSort }) {
    const updated = new URLSearchParams(params);
    updated.delete('page');
    if (next.category !== undefined) {
      if (next.category) updated.set('category', next.category);
      else updated.delete('category');
    }
    if (next.sort) {
      if (next.sort === 'name') updated.delete('sort');
      else updated.set('sort', next.sort);
    }
    setParams(updated, { replace: true });
  }

  if (favorites.length === 0) {
    return (
      <main className="store-wrap py-10">
        <h1 className="type-title">Favoritos</h1>
        <p className="mt-6 text-ink-500">Você ainda não marcou produtos como favoritos.</p>
      </main>
    );
  }

  return (
    <ProductListing
      title="Favoritos"
      total={products.data ? ordered.length : null}
      sort={sort}
      onSort={(next) => update({ sort: next })}
      activeCategory={category}
      onCategory={(slug) => update({ category: slug })}
      products={products.data ? ordered.slice((page - 1) * 24, page * 24) : undefined}
      page={page}
      pageCount={Math.ceil(ordered.length / 24)}
      onPage={(next) => { const updated = new URLSearchParams(params); updated.set('page', String(next)); setParams(updated); }}
      error={products.isError}
      empty="Nenhum favorito nessa categoria."
    />
  );
}
