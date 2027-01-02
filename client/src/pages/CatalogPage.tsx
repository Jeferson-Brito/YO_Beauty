import { notify } from '../components/feedback/Toast';
import { productDetailQuery } from '../components/catalog/productDetailQuery';
import { SponsoredBanner } from '../components/catalog/SponsoredBanner';
import { useQuery } from '@tanstack/react-query';
import { readPage } from '../components/catalog/Pagination';
import { Check, Heart, Share2, ShieldCheck, Truck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { stockLimitMessage } from '../components/catalog/LineThumb';
import { ProductCard } from '../components/catalog/ProductCard';
import { ProductListing, readProductSort, type ProductSort } from '../components/catalog/ProductListing';
import { ProductReviewSummary, ProductReviews } from '../components/catalog/ProductReviews';
import { BrandArt } from '../components/visuals/BrandArt';
import { useHome, useShop } from '../context/ShopContext';
import { track } from '../services/analytics';
import { apiGet } from '../services/api';
import type { CategoryDetail, ListResponse, ProductCard as Product } from '../types/catalog';
import { formatBRL } from '../utils/money';

function writeSort(params: URLSearchParams, sort: ProductSort) {
  if (sort === 'name') params.delete('sort');
  else params.set('sort', sort);
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const page = readPage(params.get('page'));
  const term = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const sort = readProductSort(params.get('sort'));
  const products = useQuery({
    queryKey: ['products', term, category, sort, page],
    queryFn: () => {
      const search = new URLSearchParams({ pageSize: '24', page: String(page), sort });
      if (term) search.set('q', term);
      if (category) search.set('category', category);
      return apiGet<ListResponse<Product>>(`/api/products?${search}`);
    },
  });
  useEffect(() => {
    const query = term.trim();
    if (query) track('search', { path: '/produtos', properties: { query: query.slice(0, 80) } });
  }, [term]);

  function update(next: { category?: string; sort?: ProductSort }) {
    const updated = new URLSearchParams(params);
    updated.delete('page');
    if (next.category !== undefined) {
      if (next.category) updated.set('category', next.category);
      else updated.delete('category');
    }
    if (next.sort) writeSort(updated, next.sort);
    setParams(updated, { replace: true });
  }

  return (
    <ProductListing
      title={term ? `Busca por “${term}”` : 'Produtos'}
      total={products.data ? products.data.meta?.total ?? products.data.data.length : null}
      sort={sort}
      onSort={(next) => update({ sort: next })}
      activeCategory={category}
      onCategory={(slug) => update({ category: slug })}
      products={products.data?.data}
      page={page}
      pageCount={products.data?.meta?.pageCount ?? 1}
      onPage={(next) => { const updated = new URLSearchParams(params); updated.set('page', String(next)); setParams(updated); }}
      error={products.isError}
      empty="Nenhum produto encontrado."
    />
  );
}

export function ShelfPage({ title, description, collection }: { title: string; description: string; collection: 'new' | 'sale' }) {
  const [params, setParams] = useSearchParams();
  const page = readPage(params.get('page'));
  const category = params.get('category') ?? '';
  const sort = readProductSort(params.get('sort') ?? 'recent');
  const products = useQuery({
    queryKey: ['products', collection, category, sort, page],
    queryFn: () => {
      const search = new URLSearchParams({ pageSize: '24', page: String(page), sort, collection });
      if (category) search.set('category', category);
      return apiGet<ListResponse<Product>>(`/api/products?${search}`);
    },
  });
  const empty = collection === 'new' ? 'Nenhum lançamento no momento.' : 'Nenhuma oferta no momento.';

  function update(next: { category?: string; sort?: ProductSort }) {
    const updated = new URLSearchParams(params);
    updated.delete('page');
    if (next.category !== undefined) {
      if (next.category) updated.set('category', next.category);
      else updated.delete('category');
    }
    if (next.sort) updated.set('sort', next.sort);
    setParams(updated, { replace: true });
  }

  return (
    <ProductListing
      title={title}
      description={description}
      total={products.data ? products.data.meta?.total ?? products.data.data.length : null}
      sort={sort}
      onSort={(next) => update({ sort: next })}
      activeCategory={category}
      onCategory={(slug) => update({ category: slug })}
      products={products.data?.data}
      page={page}
      pageCount={products.data?.meta?.pageCount ?? 1}
      onPage={(next) => { const updated = new URLSearchParams(params); updated.set('page', String(next)); setParams(updated); }}
      error={products.isError}
      empty={empty}
    />
  );
}

export function CategoryPage() {
  const slug = usePathSlug();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = readPage(params.get('page'));
  const sort = readProductSort(params.get('sort'));
  const category = useQuery({
    queryKey: ['category', slug, sort, page],
    queryFn: () => apiGet<{ data: CategoryDetail }>(`/api/categories/${slug}?pageSize=24&page=${page}&sort=${sort}`),
    enabled: Boolean(slug),
  });
  const payload = category.data?.data;
  useEffect(() => {
    if (!payload?.category.id || !slug) return;
    track('category_view', { path: `/categoria/${slug}`, categoryId: payload.category.id });
  }, [payload?.category.id, slug]);

  if (category.isError) {
    return (
      <main className="store-wrap py-10">
        <h1 className="type-title">Categoria</h1>
        <p className="mt-8">Categoria não encontrada.</p>
      </main>
    );
  }

  return (
    <ProductListing
      title={payload?.category.name ?? 'Categoria'}
      description={payload?.category.description}
      total={payload ? payload.products.meta?.total ?? payload.products.data.length : null}
      sort={sort}
      onSort={(next) => {
        const updated = new URLSearchParams(params);
        updated.delete('page');
        writeSort(updated, next);
        setParams(updated, { replace: true });
      }}
      activeCategory={slug ?? ''}
      onCategory={(next) => {
        const search = sort === 'name' ? '' : `?sort=${sort}`;
        navigate(next ? `/categoria/${next}${search}` : `/produtos${search}`);
      }}
      products={payload?.products.data}
      page={page}
      pageCount={payload?.products.meta?.pageCount ?? 1}
      onPage={(next) => { const updated = new URLSearchParams(params); updated.set('page', String(next)); setParams(updated); }}
      empty="Esta categoria ainda não tem produtos ativos."
    />
  );
}

export function ProductPage() {
  const navigate = useNavigate();
  const [shareMessage, setShareMessage] = useState('');
  const slug = usePathSlug();
  const home = useHome();
  const { cart, addToCart, isFavorite, toggleFavorite } = useShop();
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState(0);
  const [choices, setChoices] = useState<string[]>([]);
  const [showOptionErrors, setShowOptionErrors] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photoRotationPaused, setPhotoRotationPaused] = useState(false);
  const photoDialog = useRef<HTMLDialogElement>(null);
  const preview = (useLocation().state as { product?: Product } | null)?.product;
  const product = useQuery({
    ...productDetailQuery(slug),
    enabled: Boolean(slug),
    placeholderData: preview?.slug === slug
      ? { data: { ...preview, images: [], description: '', availableQuantity: 0 } }
      : undefined,
  });
  const item = product.data?.data;
  const category = item?.categories.find((entry) => entry.isPrimary) ?? item?.categories[0];
  const related = useQuery({
    queryKey: ['products', 'related', category?.slug],
    enabled: Boolean(item),
    queryFn: () => apiGet<ListResponse<Product>>(`/api/products?pageSize=8&sort=name${category ? '&category=' + encodeURIComponent(category.slug) : ''}`),
  });
  useEffect(() => {
    if (!item || product.isPlaceholderData) return;
    track('product_view', { path: `/produto/${item.slug}`, productId: item.id });
  }, [item, product.isPlaceholderData]);
  useEffect(() => {
    setQuantity(1);
    setNotice('');
    setChoices([]);
    setShowOptionErrors(false);
    setPhotoIndex(0);
    setPhotoRotationPaused(false);
    setShareMessage('');
  }, [slug]);

  const photoCount = item?.images.length ?? 0;
  useEffect(() => {
    if (photoCount < 2 || photoRotationPaused) return;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = window.setInterval(() => {
      if (!document.hidden && !motionPreference.matches) {
        setPhotoIndex(index => (index + 1) % photoCount);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [slug, photoCount, photoRotationPaused]);

  if (product.isError) {
    return <main className="store-wrap py-16">Produto não encontrado.</main>;
  }
  if (!item) return <main className="store-wrap py-16">Carregando produto...</main>;

  const onSale = item.salePriceCents != null && item.salePriceCents < item.priceCents;
  const photos = item.images.length
    ? item.images
    : item.coverImageUrl
      ? [{ id: 'cover', imageUrl: item.coverImageUrl, altText: item.name, sortOrder: 0 }]
      : [];
  const groups = item.variants ?? [];
  const hasVariants = groups.length > 0;
  const selected = groups.map((group, i) => group.options.find(o => o.name === choices[i]));
  const missing = groups.find((_, i) => !selected[i]);
  const optionPhoto = selected.find(o => o?.imageUrl)?.imageUrl;
  const activePhoto = photoIndex < 0 && selected[-1 - photoIndex]?.imageUrl
    ? { imageUrl: selected[-1 - photoIndex]!.imageUrl!, altText: choices[-1 - photoIndex] }
    : photos[photoIndex] ?? photos[0];
  const recommended = [
    ...(related.data?.data ?? []),
    ...(home.data?.data.sections.flatMap(section => section.products) ?? []),
  ];
  const suggestions = recommended
    .filter((entry, index) => entry.id !== item.id && recommended.findIndex(candidate => candidate.id === entry.id) === index)
    .sort((a, b) => Number(b.inStock) - Number(a.inStock))
    .slice(0, 4);
  const benefits = (home.data?.data.store.benefits ?? [])
    .slice(0, 3)
    .filter((benefit) => benefit.title !== 'Produtos originais' && benefit.title !== 'Compra segura' && benefit.title !== 'Compra garantida');
  const sponsored = home.data?.data.banners.find(banner => banner.position === 'ad-product-top');
  const selection = groups.map<[string, string]>((group, i) => [group.name, choices[i] ?? '']);
  const selectedStock = item.variantStock && !missing
    ? item.variantStock.find(entry => entry.selection.every(([name, value]) =>
        selection.some(([group, choice]) => name === group && value === choice)))?.quantity ?? 0
    : null;
  const availableQuantity = selectedStock ?? item.availableQuantity;
  const soldOut = !item.inStock || selectedStock === 0;
  const stockLabel = soldOut ? 'Sem estoque no momento' : selectedStock !== null
    ? `${selectedStock} ${selectedStock === 1 ? 'unidade disponível' : 'unidades disponíveis'}`
    : item.availability === 'low_stock' ? 'Últimas unidades' : 'Disponível';
  const favorite = isFavorite(item.id);
  const inCart = cart.reduce((n, line) => (line.productId ?? line.id) === item.id &&
    (selectedStock === null || line.selection?.every(([name, value]) =>
      selection.some(([group, choice]) => name === group && value === choice)) && line.selection.length === selection.length)
    ? n + line.quantity : n, 0);
  const room = Math.max(0, availableQuantity - inCart);

  function increase() {
    if (!item) return;
    if (room === 0 || quantity >= room) {
      const message = stockLimitMessage(availableQuantity);
      setNotice(message);
      notify(message, 'warning');
      return;
    }
    setNotice('');
    setQuantity((value) => value + 1);
  }

  function add(goToCheckout = false) {
    if (!item || product.isPlaceholderData || soldOut) return;
    if (missing) {
      setShowOptionErrors(true);
      notify('Selecione as opções destacadas para continuar.', 'warning');
      requestAnimationFrame(() => document.getElementById('product-option-' + groups.indexOf(missing))?.focus());
      return;
    }
    if (inCart + quantity > availableQuantity) {
      const message = stockLimitMessage(availableQuantity);
      setNotice(message);
      notify(message, 'warning');
      return;
    }
    const suffix = selection.map(pair => pair.join(': ')).join(' · ');
    if (!addToCart({ ...item, name: suffix ? item.name + ' — ' + suffix : item.name,
      coverImageUrl: optionPhoto ?? item.coverImageUrl }, quantity, selection)) return;
    setQuantity(1);
    if (goToCheckout) {
      navigate('/checkout');
      return;
    }
    setNotice('Adicionado ao carrinho');
    setConfirmation(count => count + 1);
    window.setTimeout(() => setNotice(''), 1600);
  }

  return (
    <main className="store-wrap py-8 sm:py-10">
      <div className="flex min-w-0 items-center justify-between gap-4">
        <nav className="flex min-w-0 items-center gap-1.5 text-xs font-normal text-ink-500" aria-label="Caminho">
          <Link to="/" className="shrink-0 hover:underline">Início</Link>
          <span aria-hidden="true" className="opacity-60">/</span>
          {category && (
            <>
              <Link to={`/categoria/${category.slug}`} className="min-w-0 truncate hover:underline">{category.name}</Link>
              <span aria-hidden="true" className="opacity-60">/</span>
            </>
          )}
          <span className="min-w-0 truncate" aria-current="page">{item.name}</span>
        </nav>

        <div className="hidden w-full max-w-sm shrink-0 empty:hidden lg:block">
          <SponsoredBanner compact banner={sponsored} />
        </div>
      </div>
      <section className={`product-detail-layout mt-5 grid min-w-0 items-start gap-5 ${hasVariants ? '' : 'product-detail-simple'}`}>
        <div className="product-gallery min-w-0">
          <div className="product-main-photo relative mx-auto w-full min-w-0 max-w-lg overflow-hidden rounded-[28px] border border-blush-200 bg-blush-50 lg:max-w-none">
            <div key={activePhoto?.imageUrl ?? item.id} className="product-photo-frame aspect-square">
              {activePhoto ? (
                <BrandArt slug={category?.slug} label={item.name} imageUrl={activePhoto.imageUrl} alt={activePhoto.altText || item.name} fit="contain" priority />
              ) : (
                <BrandArt slug={category?.slug} label={item.name} alt={item.name} />
              )}
            </div>
            {activePhoto && (
              <button type="button" onClick={() => { setPhotoRotationPaused(true); photoDialog.current?.showModal(); }} className="absolute inset-0 z-10 cursor-zoom-in" aria-label="Ampliar foto" />
            )}
          </div>
          {activePhoto && (
            <dialog ref={photoDialog} className="product-photo-dialog" aria-label={item.name}>
              <button type="button" className="product-zoom" onClick={() => photoDialog.current?.close()} aria-label="Fechar foto ampliada">
                <X size={22} aria-hidden />
              </button>
              <img src={activePhoto.imageUrl} alt={activePhoto.altText || item.name} loading="lazy" />
            </dialog>
          )}
          {photos.length > 1 || (photos.length && optionPhoto) ? (
            <div className="product-thumbnails">
              {photos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`Ver foto ${index + 1} de ${item.name}`}
                  aria-pressed={index === photoIndex}
                  onClick={() => { setPhotoRotationPaused(true); setPhotoIndex(index); }}
                  className={`product-thumbnail aspect-square w-16 min-w-0 overflow-hidden rounded-xl border bg-blush-50 transition hover:border-magenta-400 ${index === photoIndex ? 'border-magenta-600' : 'border-blush-200'}`}
                >
                  <BrandArt slug={category?.slug} label={item.name} imageUrl={photo.imageUrl} alt="" fit="contain" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="product-information min-w-0 py-1">
          {category ? (
            <Link to={`/categoria/${category.slug}`} className="type-kicker text-link">
              {category.name}
            </Link>
          ) : null}
          <div className="mt-2 flex items-start gap-2">
            <h1 className="type-product min-w-0 flex-1 break-words">{item.name}</h1>
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full border border-blush-200 text-magenta-700" aria-label="Compartilhar produto" onClick={async () => {
              try {
                await navigator.clipboard.writeText(window.location.href.split('#')[0]);
                setShareMessage('Link copiado');
                notify('Link do produto copiado.');
              } catch {
                setShareMessage('Copie o endereço do produto pela barra do navegador.');
                notify('Não foi possível copiar o link automaticamente.', 'warning');
              }
            }}><Share2 size={18} aria-hidden /></button>
          </div>
          <p role="status" className="text-sm text-magenta-700">{shareMessage}</p>
          <a href="#avaliacoes" className="inline-block underline-offset-4 hover:underline"><ProductReviewSummary slug={item.slug} cardSummary={item.reviewSummary ?? { average: null, count: 0 }} /></a>
          <a href="#avaliacoes" className="text-link ml-3 inline-flex min-h-11 items-center text-xs font-semibold">Avaliar produto</a>
          {item.shortDescription && <p className="mt-3 text-sm leading-6 text-ink-700">{item.shortDescription}</p>}
          <p className="mt-5 flex flex-wrap items-baseline gap-x-3 text-price">
            {onSale ? <span className="text-base text-ink-500 line-through">{formatBRL(item.priceCents)}</span> : null}
            <span className="text-3xl font-semibold">{formatBRL(item.effectivePriceCents)}</span>
          </p>

          {groups.map((group, i) => (
            <fieldset key={group.name} id={'product-option-' + i} tabIndex={-1}
              aria-describedby={showOptionErrors && !selected[i] ? 'product-option-error-' + i : undefined}
              className={`mt-5 scroll-mt-[var(--store-header-offset,100px)] rounded-xl ${showOptionErrors && !selected[i] ? 'border border-red-500 p-3' : ''}`}>
              <legend className="mb-2 font-semibold">{group.name} <span className="text-sm font-normal text-ink-500">{choices[i] || '· Escolha uma opção'}</span></legend>
              <div className="flex flex-wrap gap-2">
                {group.options.map(option => (
                  <button key={option.name} type="button" aria-pressed={choices[i] === option.name}
                    className="flex min-h-11 items-center gap-2 rounded-xl border border-blush-200 px-3 py-1 text-sm hover:border-magenta-400 aria-pressed:border-magenta-700 aria-pressed:bg-blush-100 aria-pressed:text-magenta-900 aria-pressed:ring-1 aria-pressed:ring-magenta-700"
                    onClick={() => {
                      const next = [...choices];
                      next[i] = option.name;
                      setChoices(next);
                      setQuantity(1);
                      const fallback = selected.findIndex((o, j) => j !== i && o?.imageUrl);
                      setPhotoRotationPaused(true);
                      setPhotoIndex(option.imageUrl ? -1 - i : -1 - fallback);
                      setNotice('');
                    }}>
                    {option.imageUrl && <img className="size-11 rounded-lg bg-white object-contain" src={option.imageUrl} alt="" />}
                    {option.name}
                  </button>
                ))}
              </div>
            {showOptionErrors && !selected[i] && (
                <p id={'product-option-error-' + i} className="mt-2 text-sm font-medium text-red-700">
                  {['cor', 'tamanho', 'modelo'].includes(group.name.toLocaleLowerCase('pt-BR'))
                    ? 'Escolha ' + (group.name.toLocaleLowerCase('pt-BR') === 'cor' ? 'a ' : 'o ') + group.name.toLocaleLowerCase('pt-BR') + '.'
                    : 'Escolha uma opção de ' + group.name + '.'}
                </p>
              )}
            </fieldset>
          ))}
          {hasVariants && (
            <button type="button" className="btn-cart mt-4 min-h-11 min-[720px]:hidden" disabled={product.isPlaceholderData || soldOut} onClick={() => add(true)}>
            {soldOut ? 'Sem estoque' : 'Comprar agora'}
          </button>
          )}
        </div>
        <aside className="product-purchase min-w-0 rounded-3xl border border-blush-200 bg-white p-4 sm:p-5" aria-label="Compra">
          <h2 className="text-lg font-semibold">Opções de compra</h2>
          {home.data?.data.store.freeShippingMessage && (
            <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-900">
              <Truck size={18} className="shrink-0" aria-hidden />
              <span>{home.data.data.store.freeShippingMessage}</span>
            </p>
          )}
          <p className="mt-3 text-sm font-semibold text-magenta-700">{product.isPlaceholderData ? 'Consultando disponibilidade…' : stockLabel}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="flex h-11 items-center rounded-full border border-blush-200">
              <button type="button" className="grid h-11 w-11 place-items-center text-lg text-ink-700 transition hover:bg-blush-100" aria-label="Diminuir quantidade" onClick={() => { setNotice(''); setQuantity((value) => Math.max(1, value - 1)); }}>−</button>
              <span className="min-w-8 px-1 text-center text-sm font-semibold" aria-live="polite">{quantity}</span>
              <button type="button" className="grid h-11 w-11 place-items-center text-lg text-ink-700 transition hover:bg-blush-100" aria-label="Aumentar quantidade" disabled={product.isPlaceholderData} onClick={increase}>+</button>
            </div>
            <button
              type="button"
              aria-pressed={favorite}
              aria-label={favorite ? `Remover ${item.name} dos favoritos` : `Favoritar ${item.name}`}
              onClick={() => toggleFavorite(item.id)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-blush-200 text-magenta-600 transition hover:border-magenta-400 hover:bg-blush-50"
            >
              <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </div>
          <div className="mt-4 grid gap-2">
            <button type="button" className={`btn-cart min-h-11 ${hasVariants ? 'max-[719px]:hidden' : ''}`} disabled={product.isPlaceholderData || soldOut} onClick={() => add(true)}>
              Comprar agora
            </button>
            <button type="button" className="btn-cart cart-feedback-button product-cart-secondary min-h-11 w-full" disabled={product.isPlaceholderData || soldOut} onClick={() => add()}>
              {notice === 'Adicionado ao carrinho' && <span key={'ring-' + confirmation} className="cart-feedback-ring" aria-hidden />}
              {notice === 'Adicionado ao carrinho' && <Check key={confirmation} className="cart-confirmation mr-2 shrink-0" size={18} aria-hidden />}
              {soldOut ? 'Sem estoque' : 'Adicionar ao carrinho'}
            </button>
          </div>
          <div className="mt-3 flex min-h-6 flex-wrap items-center gap-x-4 text-sm text-magenta-700">
            <span role="status">{notice}</span>
            {inCart > 0 && <Link className="ml-auto font-semibold underline underline-offset-4" to="/carrinho">Ver carrinho ({inCart})</Link>}
          </div>

          <div className="mt-3 empty:hidden lg:hidden"><SponsoredBanner compact banner={sponsored} /></div>
          <div className="mt-2 flex items-start gap-2.5 border-t border-blush-200 pt-4">
            <ShieldCheck size={19} className="mt-0.5 shrink-0 text-magenta-700" aria-hidden />
            <div>
              <Link to="/pagina/contato" className="text-link text-sm font-semibold underline-offset-4 hover:underline">Compra garantida</Link>
              <p className="mt-1 text-xs leading-5 text-ink-700">Conte com o atendimento da Yo Beauty se houver algum problema com seu pedido.</p>
            </div>
          </div>
          {benefits.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {benefits.map((benefit) => (
                <li key={benefit.title} className="text-sm text-ink-700">
                  <strong className="font-semibold text-magenta-700">{benefit.title}</strong>
                  {benefit.description ? <span className="text-ink-500"> · {benefit.description}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </aside>
      </section>

      {item.description && item.description !== item.shortDescription && (
        <section className="mt-8 rounded-3xl border border-blush-200 bg-white p-5 sm:p-7">
          <h2 className="type-section">Detalhes do produto</h2>
          <p className="mt-3 max-w-3xl whitespace-pre-line break-words leading-7 text-ink-700">{item.description}</p>
        </section>
      )}

      <ProductReviews key={item.slug} slug={item.slug} />

      {suggestions.length > 0 ? (
        <section className="mt-14">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 className="type-section">Você também pode gostar</h2>
            <Link to={category ? '/categoria/' + category.slug : '/produtos'} className="text-link inline-flex min-h-11 items-center text-sm font-semibold">
              {category ? 'Ver mais em ' + category.name : 'Ver todos os produtos'}
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 items-stretch gap-3 md:grid-cols-4 lg:gap-5">
            {suggestions.map((entry) => (
              <ProductCard key={entry.id} product={entry} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

function usePathSlug() {
  const { slug } = useParams();
  return slug ?? '';
}
