import { useQuery } from '@tanstack/react-query';
import { readPage } from '../components/catalog/Pagination';
import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { stockLimitMessage } from '../components/catalog/LineThumb';
import { ProductCard } from '../components/catalog/ProductCard';
import { ProductListing, readProductSort, type ProductSort } from '../components/catalog/ProductListing';
import { ProductReviewSummary, ProductReviews } from '../components/catalog/ProductReviews';
import { BrandArt } from '../components/visuals/BrandArt';
import { useHome, useShop } from '../context/ShopContext';
import { track } from '../services/analytics';
import { apiGet } from '../services/api';
import type { CategoryDetail, ListResponse, ProductCard as Product, ProductDetail } from '../types/catalog';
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
  const slug = usePathSlug();
  const home = useHome();
  const { cart, addToCart, isFavorite, toggleFavorite } = useShop();
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState('');
  const [choices, setChoices] = useState<string[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const product = useQuery({
    queryKey: ['product', slug],
    queryFn: () => apiGet<{ data: ProductDetail }>(`/api/products/${slug}`),
    enabled: Boolean(slug),
  });
  const item = product.data?.data;
  const category = item?.categories.find((entry) => entry.isPrimary) ?? item?.categories[0];
  const related = useQuery({
    queryKey: ['products', 'related', category?.slug],
    enabled: Boolean(category?.slug),
    queryFn: () => apiGet<ListResponse<Product>>(`/api/products?category=${category?.slug}&pageSize=8&sort=name`),
  });
  useEffect(() => {
    if (!item) return;
    track('product_view', { path: `/produto/${item.slug}`, productId: item.id });
  }, [item]);
  useEffect(() => {
    setQuantity(1);
    setNotice('');
    setChoices([]);
    setPhotoIndex(0);
  }, [slug]);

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
  const selected = groups.map((group, i) => group.options.find(o => o.name === choices[i]));
  const missing = groups.find((_, i) => !selected[i]);
  const optionPhoto = selected.find(o => o?.imageUrl)?.imageUrl;
  const activePhoto = photoIndex < 0 && selected[-1 - photoIndex]?.imageUrl
    ? { imageUrl: selected[-1 - photoIndex]!.imageUrl!, altText: choices[-1 - photoIndex] }
    : photos[photoIndex] ?? photos[0];
  const suggestions = (related.data?.data ?? []).filter((entry) => entry.id !== item.id).slice(0, 4);
  const benefits = (home.data?.data.store.benefits ?? [])
    .slice(0, 3)
    .filter((benefit) => benefit.title !== 'Produtos originais' && benefit.title !== 'Compra segura');
  const stockLabel = item.availability === 'low_stock' ? 'Últimas unidades' : item.inStock ? 'Disponível' : 'Sem estoque no momento';
  const favorite = isFavorite(item.id);
  const inCart = cart.reduce((n, line) => (line.productId ?? line.id) === item.id ? n + line.quantity : n, 0);
  const room = Math.max(0, item.availableQuantity - inCart);

  function increase() {
    if (!item) return;
    if (room === 0 || quantity >= room) {
      setNotice(stockLimitMessage(item.availableQuantity));
      return;
    }
    setNotice('');
    setQuantity((value) => value + 1);
  }

  function add() {
    if (!item?.inStock) return;
    if (inCart + quantity > item.availableQuantity) {
      setNotice(stockLimitMessage(item.availableQuantity));
      return;
    }
    if (missing) return;
    const selection = groups.map<[string, string]>((group, i) => [group.name, choices[i]]);
    const suffix = selection.map(pair => pair.join(': ')).join(' · ');
    if (!addToCart({ ...item, name: suffix ? item.name + ' — ' + suffix : item.name,
      coverImageUrl: optionPhoto ?? item.coverImageUrl }, quantity, selection)) return;
    setQuantity(1);
    setNotice('Adicionado ao carrinho');
    window.setTimeout(() => setNotice(''), 1600);
  }

  return (
    <main className="store-wrap py-8 sm:py-10">
      <nav className="flex min-w-0 items-center gap-2 overflow-hidden text-xs tracking-[0.08em] text-ink-500 uppercase" aria-label="Caminho">
        <Link to="/" className="shrink-0 hover:text-magenta-600">Início</Link>
        <span aria-hidden="true">/</span>
        {category ? (
          <>
            <Link to={`/categoria/${category.slug}`} className="shrink-0 hover:text-magenta-600">{category.name}</Link>
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span className="min-w-0 truncate text-ink-700">{item.name}</span>
      </nav>

      <section className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div>
          <div className="mx-auto w-full max-w-md overflow-hidden rounded-[28px] border border-blush-200 bg-blush-50 lg:max-w-none">
            <div className="aspect-square">
              {activePhoto ? (
                <BrandArt slug={category?.slug} label={item.name} imageUrl={activePhoto.imageUrl} alt={activePhoto.altText || item.name} fit="contain" />
              ) : (
                <BrandArt slug={category?.slug} label={item.name} alt={item.name} />
              )}
            </div>
          </div>
          {photos.length > 1 || (photos.length && optionPhoto) ? (
            <div className="mx-auto mt-3 flex max-w-md justify-center gap-2 lg:max-w-none">
              {photos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`Ver foto ${index + 1} de ${item.name}`}
                  aria-pressed={index === photoIndex}
                  onClick={() => setPhotoIndex(index)}
                  className={`aspect-square w-16 min-w-0 overflow-hidden rounded-2xl border bg-blush-50 transition hover:border-magenta-400 ${index === photoIndex ? 'border-magenta-600' : 'border-blush-200'}`}
                >
                  <BrandArt slug={category?.slug} label={item.name} imageUrl={photo.imageUrl} alt="" fit="contain" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="lg:pt-2">
          {category ? (
            <Link to={`/categoria/${category.slug}`} className="type-kicker text-link">
              {category.name}
            </Link>
          ) : null}
          <h1 className="type-product mt-2 break-words">{item.name}</h1>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3 text-price">
            {onSale ? <span className="text-base text-ink-500 line-through">{formatBRL(item.priceCents)}</span> : null}
            <span className="text-3xl font-semibold">{formatBRL(item.effectivePriceCents)}</span>
          </p>
          <ProductReviewSummary slug={item.slug} />
          <p className={`mt-4 inline-flex rounded-full px-3 py-1 text-xs font-semibold tracking-[0.08em] uppercase ${item.inStock ? 'bg-blush-100 text-magenta-700' : 'bg-blush-50 text-ink-500'}`}>
            {stockLabel}
          </p>

          {groups.map((group, i) => (
            <fieldset key={group.name} className="mt-5">
              <legend className="mb-2 font-semibold">{group.name} <span className="text-sm font-normal text-ink-500">{choices[i] || '· Escolha uma opção'}</span></legend>
              <div className="flex flex-wrap gap-2">
                {group.options.map(option => (
                  <button key={option.name} type="button" aria-pressed={choices[i] === option.name}
                    className="flex min-h-11 items-center gap-2 rounded-xl border border-blush-200 px-3 py-1 text-sm hover:border-magenta-400 aria-pressed:border-magenta-700 aria-pressed:bg-blush-100 aria-pressed:text-magenta-900 aria-pressed:ring-1 aria-pressed:ring-magenta-700"
                    onClick={() => {
                      const next = [...choices];
                      next[i] = option.name;
                      setChoices(next);
                      const fallback = selected.findIndex((o, j) => j !== i && o?.imageUrl);
                      setPhotoIndex(option.imageUrl ? -1 - i : -1 - fallback);
                      setNotice('');
                    }}>
                    {option.imageUrl && <img className="size-11 rounded-lg bg-white object-contain" src={option.imageUrl} alt="" />}
                    {option.name}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <div className="flex h-11 items-center rounded-full border border-blush-200">
              <button type="button" className="grid h-11 w-11 place-items-center text-lg text-ink-700 transition hover:bg-blush-100" aria-label="Diminuir quantidade" onClick={() => { setNotice(''); setQuantity((value) => Math.max(1, value - 1)); }}>−</button>
              <span className="min-w-8 px-1 text-center text-sm font-semibold" aria-live="polite">{quantity}</span>
              <button type="button" className="grid h-11 w-11 place-items-center text-lg text-ink-700 transition hover:bg-blush-100" aria-label="Aumentar quantidade" onClick={increase}>+</button>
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
            <button type="button" className="btn-cart h-11 w-full sm:w-auto sm:max-w-xs sm:flex-1" disabled={!item.inStock || !!missing} onClick={add}>
              {!item.inStock ? 'Sem estoque' : missing ? 'Escolha ' + missing.name : 'Adicionar ao carrinho'}
            </button>
          </div>
          <div className="mt-3 flex min-h-6 flex-wrap items-center gap-x-4 text-sm text-magenta-700">
            <span role="status">{notice}</span>
            {inCart > 0 && <Link className="ml-auto font-semibold underline underline-offset-4" to="/carrinho">Ver carrinho ({inCart})</Link>}
          </div>
          {item.shortDescription ? <p className="type-lead mt-4 max-w-xl">{item.shortDescription}</p> : null}
          <p className="type-body mt-2 max-w-xl">{item.description}</p>

          {benefits.length > 0 ? (
            <ul className="mt-2 space-y-2 border-t border-blush-200 pt-5">
              {benefits.map((benefit) => (
                <li key={benefit.title} className="text-sm text-ink-700">
                  <strong className="font-semibold text-magenta-700">{benefit.title}</strong>
                  {benefit.description ? <span className="text-ink-500"> · {benefit.description}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <ProductReviews slug={item.slug} />

      {suggestions.length > 0 ? (
        <section className="mt-14">
          <h2 className="type-section">Você também pode gostar</h2>
          <div className="mt-6 grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-6">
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
