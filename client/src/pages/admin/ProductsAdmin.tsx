import { notify, useToastFeedback } from '../../components/feedback/Toast';
import { ProductMedia, prepareGroups, savePhotos, type Media } from './ProductMedia';
import { ArrowLeft, Check as CheckIcon, Plus } from 'lucide-react';
import { Pagination } from '../../components/catalog/Pagination';
import { BrandArt } from '../../components/visuals/BrandArt';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet, apiSend } from '../../services/api';
import type { AdminCategory, AdminProduct, AdminProductSummary, ProductChange, ProductStatus } from '../../types/admin';
import type { DataResponse, ListResponse } from '../../types/catalog';
import { centsFromInput, formatBRL, reaisInput } from '../../utils/money';
import { variantCombinations, variantKey } from '../../utils/variant-stock';
import { ProductPreview } from './ProductPreview';
import { ProductDescriptionEditor } from './ProductDescriptionEditor';
import { Check, Field, Notice, PageHeader, Panel, Select, TextInput } from './ui';

const statusLabel: Record<ProductStatus, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  DRAFT: 'Rascunho',
  ARCHIVED: 'Arquivado',
};

export function ProductListPage() {
  const [term, setTerm] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'ALL' | ProductStatus>('ALL');
  const [page, setPage] = useState(1);
  const products = useQuery({
    queryKey: ['admin', 'products', query, status, page],
    queryFn: () => apiGet<ListResponse<AdminProductSummary>>(`/api/admin/products?pageSize=20&page=${page}&status=${status}${query ? `&q=${encodeURIComponent(query)}` : ''}`),
  });

  const rows = products.data?.data ?? [];
  const total = products.data?.meta?.total;

  return (
    <div>
      <PageHeader
        title="Produtos"
        action={<Link to="/admin/produtos/novo" className="btn-cart w-auto shrink-0 gap-2 px-6"><Plus size={16} /> Novo produto</Link>}
      />
      <form
        className="admin-filter-bar mb-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(term.trim()); setPage(1);
        }}
      >
        <TextInput type="search" value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Buscar por nome ou código" aria-label="Buscar produtos" className="min-w-0 flex-1" />
        <Select value={status} onChange={(event) => { setStatus(event.target.value as 'ALL' | ProductStatus); setPage(1); }} className="col-span-2 row-start-2 min-h-11 sm:col-span-1 sm:row-start-auto sm:w-40" aria-label="Situação">
          <option value="ALL">Todos</option>
          <option value="ACTIVE">Ativos</option>
          <option value="INACTIVE">Inativos</option>
          <option value="DRAFT">Rascunhos</option>
          <option value="ARCHIVED">Arquivados</option>
        </Select>
        <button type="submit" className="btn-cart w-auto shrink-0 px-6 sm:w-32">Buscar</button>
      </form>
      {products.isError ? <div className="mb-4"><Notice>Não foi possível carregar os produtos. Confira sua conexão e tente novamente.</Notice><button type="button" className="admin-secondary-button mt-2" onClick={() => void products.refetch()}>Tentar novamente</button></div> : null}
      <div className="overflow-hidden rounded-[1.75rem] border border-blush-200 bg-white shadow-sm">
        <div className="hidden grid-cols-[minmax(0,1fr)_8rem_8rem_7rem] gap-4 border-b border-blush-100 px-4 py-3 text-[11px] tracking-[0.14em] text-ink-500 uppercase sm:grid">
          <span>Produto</span>
          <span>Preço</span>
          <span>Estoque</span>
          <span>Situação</span>
        </div>
        {rows.map((product) => {
          const onSale = product.salePriceCents != null && product.salePriceCents < product.priceCents;
          return (
            <Link key={product.id} to={`/admin/produtos/${product.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border-t border-blush-100 px-3 py-3 transition first:border-t-0 hover:bg-blush-50 sm:grid-cols-[minmax(0,1fr)_8rem_8rem_7rem] sm:items-center sm:gap-4">
              <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl border border-blush-200 bg-blush-50">
                  <BrandArt label={product.name} imageUrl={product.coverImageUrl} alt="" fit="contain" className="p-1" />
                </span>
                <span className="min-w-0">
                  <span className="block break-words font-medium text-ink-900">{product.name}</span>
                  <span className="mt-0.5 block text-xs text-ink-500">{product.sku}</span>
                  {product.featured || product.isNewArrival ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {product.featured ? <span className="rounded-full bg-blush-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-magenta-700 uppercase">Destaque</span> : null}
                      {product.isNewArrival ? <span className="rounded-full bg-gold-300/40 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-gold-700 uppercase">Lançamento</span> : null}
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="text-sm">
                {onSale ? <span className="mr-2 text-xs text-ink-500 line-through">{formatBRL(product.priceCents)}</span> : null}
                <span className="font-semibold text-price">{formatBRL(onSale ? product.effectivePriceCents : product.priceCents)}</span>
              </span>
              <span className={`text-right text-sm sm:text-left ${product.stockQuantity === 0 ? 'font-medium text-magenta-700' : 'text-ink-700'}`}>
                {product.stockQuantity === 0 ? 'Sem estoque' : `${product.stockQuantity} em estoque`}
              </span>
              <span className="col-span-2 sm:col-span-1"><StatusPill status={product.status} /></span>
            </Link>
          );
        })}
        {products.data && rows.length === 0 ? <p className="p-6 text-sm text-ink-500">Nenhum produto encontrado.</p> : null}
      </div>
      <Pagination page={page} pageCount={products.data?.meta?.pageCount ?? 1} onPage={(next) => { setPage(next); window.scrollTo({ top: 0, behavior: 'instant' }); }} />
      {total != null ? <p className="mt-3 text-sm text-ink-500">{total === 1 ? '1 produto' : `${total} produtos`}</p> : null}
    </div>
  );
}

function StatusPill({ status }: { status: ProductStatus }) {
  const tone = status === 'ACTIVE'
    ? 'bg-blush-100 text-magenta-700'
    : status === 'INACTIVE'
      ? 'bg-zinc-100 text-zinc-500'
      : 'bg-zinc-100 text-zinc-400';
  return <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase ${tone}`}>{statusLabel[status]}</span>;
}

const dimensions = [
  ['weightKg', 'Peso (kg)', '0,200'],
  ['lengthCm', 'Comprimento (cm)', '15'],
  ['widthCm', 'Largura (cm)', '10'],
  ['heightCm', 'Altura (cm)', '5'],
] as const;

type Dimension = typeof dimensions[number][0];

type Draft = {
  sku: string;
  brand: string;
  tags: string;
  dimensions: Record<Dimension, string>;

  name: string;
  slug: string;
  description: string;
  shortDescription: string;
  price: string;
  sale: string;
  stock: string;
  status: ProductStatus;
  featured: boolean;
  isNewArrival: boolean;
  categoryIds: string[];
  primaryId: string;
};

function draftFrom(product?: AdminProduct): Draft {
  const primary = product?.categories.find((category) => category.isPrimary) ?? product?.categories[0];
  return {
    sku: product?.sku ?? '',
    brand: product?.catalogDetails?.brand ?? '',
    tags: product?.catalogDetails?.tags ?? '',
    dimensions: {
      weightKg: String(product?.catalogDetails?.weightKg ?? ''),
      lengthCm: String(product?.catalogDetails?.lengthCm ?? ''),
      widthCm: String(product?.catalogDetails?.widthCm ?? ''),
      heightCm: String(product?.catalogDetails?.heightCm ?? ''),
    },
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    description: product?.description ?? '',
    shortDescription: product?.shortDescription ?? '',
    price: product ? reaisInput(product.priceCents) : '',
    sale: product?.salePriceCents != null ? reaisInput(product.salePriceCents) : '',
    stock: product ? String(product.stockQuantity) : '0',
    status: product?.status ?? 'ACTIVE',
    featured: product?.featured ?? false,
    isNewArrival: product?.isNewArrival ?? false,
    categoryIds: product?.categories.map((category) => category.id) ?? [],
    primaryId: primary?.id ?? '',
  };
}

export function ProductFormPage() {
  const { id } = useParams();
  const location = useLocation();
  const photoError = location.state && typeof location.state === 'object' && 'photoError' in location.state
    ? String((location.state as { photoError?: string }).photoError ?? '')
    : '';
  const product = useQuery({
    queryKey: ['admin', 'product', id],
    enabled: Boolean(id),
    queryFn: () => apiGet<DataResponse<AdminProduct>>(`/api/admin/products/${id}`),
  });
  if (id && product.isLoading) return <p>Carregando produto...</p>;
  if (id && product.isError) return <div><Notice>{product.error instanceof ApiError && product.error.status === 404 ? 'Produto não encontrado.' : 'Não foi possível carregar o produto. Confira sua conexão e tente novamente.'}</Notice><button type="button" className="admin-secondary-button mt-2" onClick={() => void product.refetch()}>Tentar novamente</button></div>;
  return <ProductForm key={id ?? 'novo'} product={product.data?.data} photoError={photoError} />;
}

function ProductForm({ product, photoError = '' }: { product?: AdminProduct; photoError?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const categories = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => apiGet<DataResponse<AdminCategory[]>>('/api/admin/categories'),
  });
  const changes = useQuery({
    queryKey: ['admin', 'changes', product?.id],
    enabled: Boolean(product),
    queryFn: () => apiGet<DataResponse<ProductChange[]>>(`/api/admin/products/${product?.id}/changes`),
  });
  const [draft, setDraft] = useState<Draft>(() => draftFrom(product));
  const [error, setError] = useState(photoError);
  const errorRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState('');
  useToastFeedback(saved, 'success');
  const [saving, setSaving] = useState(false);
  const [media, setMedia] = useState<Media>({ photos: product?.images ?? [], groups: product?.variants ?? [] });
  const [separateStock, setSeparateStock] = useState(!product || Boolean(product.variantStock));
  const [variantQuantities, setVariantQuantities] = useState(() => new Map(
    (product?.variantStock ?? []).map(row => [variantKey(row.selection), String(row.quantity)]),
  ));
  const [unallocated, setUnallocated] = useState(String(product?.unallocatedStock ?? 0));
  const [stockUpdatedAt, setStockUpdatedAt] = useState(product?.updatedAt);
  const hasOptions = media.groups.length > 0;
  const trackVariants = hasOptions && separateStock;
  const combinations = trackVariants ? variantCombinations(media.groups) : [];
  const variantStock = trackVariants ? combinations.map(selection => ({
    selection,
    quantity: Number(variantQuantities.get(variantKey(selection)) || '0'),
  })) : null;
  const totalStock = variantStock?.reduce((total, row) => total + row.quantity, 0) ?? Number(draft.stock);

  function patch(partial: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function invalid(message: string, id?: string) {
    setError(message);
    requestAnimationFrame(() => {
      const target = (id ? document.getElementById(id) : null) ?? errorRef.current;
      target?.focus();
      target?.scrollIntoView({ block: 'center' });
    });
  }

  async function save() {
    if (saving) return;
    setError('');
    setSaved('');
    if (draft.name.trim().length < 2) return invalid('Informe um nome com pelo menos dois caracteres.', 'product-name');
    if (!draft.primaryId) return invalid('Escolha a categoria principal.', 'product-category');
    if (draft.description.length > 5000) return invalid('Reduza a descrição para até 5.000 caracteres.', 'product-description');
    if (!draft.description.trim()) return invalid('Preencha a descrição do produto.', 'product-description');
    const priceCents = draft.price.trim() ? centsFromInput(draft.price) : null;
    const salePriceCents = draft.sale.trim() ? centsFromInput(draft.sale) : null;
    const stockQuantity = totalStock;
    if (priceCents == null || salePriceCents === null && draft.sale.trim()) {
      invalid('Informe um preço válido, por exemplo 29,90.', priceCents == null ? 'product-price' : 'product-sale');
      return;
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 1_000_000 ||
      variantStock?.some(row => !Number.isInteger(row.quantity) || row.quantity < 0) ||
      trackVariants && (!Number.isInteger(Number(unallocated)) || Number(unallocated) < 0 || Number(unallocated) > 1_000_000)) {
      invalid('Use quantidades inteiras e não negativas, com até 1.000.000 de unidades no total.', 'product-stock');
      return;
    }
    if (trackVariants && !combinations.length) {
      setError('Preencha as opções e mantenha até 100 combinações para controlar o estoque por variação.');
      return;
    }
    const unique = (rows: {name: string}[]) => rows.every(r => r.name.trim()) && new Set(rows.map(r => r.name.trim().toLocaleLowerCase('pt-BR'))).size === rows.length;
    if (!unique(media.groups) || media.groups.some(g => !unique(g.options))) {
      setError('Preencha os nomes das variações e opções sem repetir nomes no mesmo grupo.');
      return;
    }
    const measurements = {} as Record<Dimension, number | null>;
    for (const [key, label] of dimensions) {
      const raw = draft.dimensions[key].trim();
      const value = raw ? Number(raw.replace(',', '.')) : null;
      if (value != null && (!Number.isFinite(value) || value <= 0 || value > 100000)) {
        return invalid(`Informe um valor positivo de até 100.000 em ${label}.`, `product-${key}`);
      }
      measurements[key] = value;
    }
    setSaving(true);
    const body = {
      name: draft.name,
      sku: draft.sku || undefined,
      catalogDetails: { brand: draft.brand, tags: draft.tags, ...measurements },
      slug: draft.slug || undefined,
      description: draft.description,
      shortDescription: draft.shortDescription || null,
      priceCents,
      salePriceCents,
      stockQuantity,
      status: draft.status,
      featured: draft.featured,
      isNewArrival: draft.isNewArrival,
      categories: draft.categoryIds.map((categoryId) => ({ categoryId, isPrimary: categoryId === draft.primaryId })),
    };
    try {
      const variants = await prepareGroups(media.groups);
      setMedia({ ...media, groups: variants });
      const payload = { ...body, variants, variantStock, stockUpdatedAt, unallocatedStock: trackVariants ? Number(unallocated) : 0 };
      const response = product
        ? await apiSend<DataResponse<AdminProduct>>(`/api/admin/products/${product.id}`, 'PATCH', payload)
        : await apiSend<DataResponse<AdminProduct>>('/api/admin/products', 'POST', payload);
      let photoMessage = '';
      try {
        await savePhotos(response.data.id, response.data.images, media.photos);
      } catch (caught) {
        photoMessage = 'Produto salvo. Confira as fotos. ' + (caught instanceof ApiError ? caught.message : 'Falha ao enviar imagens.');
      }
      await queryClient.invalidateQueries();
      if (!product) {
        if (!photoMessage) notify('Produto cadastrado.');
        navigate('/admin/produtos/' + response.data.id, { replace: true, state: { photoError: photoMessage } });
        return;
      }
      const fresh = await apiGet<DataResponse<AdminProduct>>('/api/admin/products/' + product.id);
      setMedia({ photos: fresh.data.images, groups: fresh.data.variants });
      setStockUpdatedAt(fresh.data.updatedAt);
      setDraft(draftFrom(fresh.data));
      setUnallocated(String(fresh.data.unallocatedStock ?? 0));
      setVariantQuantities(new Map((fresh.data.variantStock ?? []).map(row => [variantKey(row.selection), String(row.quantity)])));
      if (photoMessage) setError(photoMessage);
      else setSaved('Produto salvo.');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'product', product.id] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'changes', product.id] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="mx-auto max-w-[1200px] space-y-3 [&_.admin-panel]:rounded-xl [&_.admin-panel]:p-4 [&_.admin-panel>div:first-child]:mb-3 xl:[&_.field]:min-h-8 xl:[&_.field]:rounded-md xl:[&_.field]:py-1 xl:[&_.field]:text-xs xl:[&_.admin-field]:text-xs" onSubmit={event => { event.preventDefault(); void save(); }}>
      <Link to="/admin/produtos" className="text-link inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft size={16} aria-hidden /> Voltar para a lista</Link>
      <PageHeader title={product ? 'Editar produto' : 'Novo produto'} hint={product ? `${product.name} · ${product.sku}` : undefined} action={
        <div className="hidden items-center gap-2 xl:flex">
          <Link to="/admin/produtos" className="admin-secondary-button min-h-11">Cancelar</Link>
          <button type="submit" className="btn-cart min-h-11 w-auto gap-2 px-5" disabled={saving}><CheckIcon size={16} aria-hidden />{saving ? 'Salvando…' : 'Salvar produto'}</button>
        </div>
      } />
      <ProductPreview name={draft.name} category={categories.data?.data.find(category => category.id === draft.primaryId)?.name}
        shortDescription={draft.shortDescription} description={draft.description} price={centsFromInput(draft.price)}
        sale={draft.sale.trim() ? centsFromInput(draft.sale) : null} stock={totalStock} media={media} />
      <fieldset disabled={saving} className="grid min-w-0 items-start gap-4 xl:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,2.05fr)_minmax(16rem,1fr)]">
      <Panel title="Identificação">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nome do produto">
            <TextInput id="product-name" value={draft.name} maxLength={120} placeholder="Ex. Batom Matte Intenso 4 g" onChange={event => patch({ name: event.target.value })} />
          </Field>
          <Field label="Slug (URL)">
            <TextInput maxLength={80} placeholder={draft.name.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0,80) || 'Gerado automaticamente'} value={draft.slug} onChange={event => patch({ slug: event.target.value })} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Descrição curta (opcional)">
              <TextInput maxLength={240} placeholder="Resumo para a vitrine" value={draft.shortDescription} onChange={event => patch({ shortDescription: event.target.value })} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <ProductDescriptionEditor value={draft.description} onChange={description => patch({ description })} />
          </div>
        </div>
      </Panel>
      <div className="grid min-w-0 gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
      <Panel title="Status do produto">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Situação</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-blush-50 p-1">
            {(['ACTIVE', 'DRAFT', 'INACTIVE', ...(product?.status === 'ARCHIVED' ? ['ARCHIVED'] : [])] as ProductStatus[]).map(value => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-md px-1 text-xs has-checked:bg-white has-checked:font-semibold has-checked:text-magenta-700 focus-within:outline-2">
                <input type="radio" name="product-status" className="sr-only" checked={draft.status === value} onChange={() => patch({ status: value as ProductStatus })} />
                {draft.status === value && <CheckIcon aria-hidden size={12} />}{statusLabel[value]}
              </label>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input type="checkbox" role="switch" className="peer sr-only" checked={draft.status === 'ACTIVE'} onChange={event => patch({ status: event.target.checked ? 'ACTIVE' : 'INACTIVE' })} />
            <span aria-hidden className="relative h-3.5 w-6 rounded-full bg-zinc-400 after:absolute after:left-0.5 after:top-0.5 after:size-2.5 after:rounded-full after:bg-white peer-checked:bg-magenta-700 peer-checked:after:translate-x-2.5 peer-focus-visible:outline-2" />
            Visível na loja online
          </label>
        </fieldset>
        <div className="mt-3 flex flex-wrap gap-x-4">
          <Check label="Produto em destaque" checked={draft.featured} onChange={(featured) => patch({ featured })} />
          <Check label="Lançamento" checked={draft.isNewArrival} onChange={(isNewArrival) => patch({ isNewArrival })} />
        </div>
      </Panel>
        <Panel title="Categorias e organização">
          <div className="space-y-2">
          <Field label="Categoria">
            <Select id="product-category" value={draft.primaryId} onChange={event => {
              const primaryId = event.target.value;
              patch({ primaryId, categoryIds: [...new Set([...draft.categoryIds.filter(id => id !== draft.primaryId), primaryId].filter(Boolean))] });
            }}>
              <option value="">{categories.isPending ? 'Carregando categorias…' : 'Selecione uma categoria'}</option>
              {categories.data?.data.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
            </Select>
          </Field>
          <Field label="Marca / Fabricante"><TextInput value={draft.brand} maxLength={120} placeholder="Ex. Yo Beauty" onChange={event => patch({ brand: event.target.value })} /></Field>
          <Field label="Tags"><TextInput value={draft.tags} maxLength={240} placeholder="Ex. vegano, batom, matte" onChange={event => patch({ tags: event.target.value })} /></Field>
          </div>
        {categories.isError && <button type="button" className="admin-secondary-button mt-3" onClick={() => void categories.refetch()}>Tentar carregar categorias</button>}
        </Panel>
        <Panel title="Dimensões e peso (para cálculo de frete)">
          <div className="grid grid-cols-2 gap-2">
            {dimensions.map(([key, label, placeholder]) => (
              <Field key={key} label={label}>
                <TextInput id={`product-${key}`} inputMode="decimal" value={draft.dimensions[key]} placeholder={placeholder}
                  onChange={event => patch({ dimensions: { ...draft.dimensions, [key]: event.target.value } })} />
              </Field>
            ))}
          </div>
        </Panel>
      </div>
      <div className="grid min-w-0 gap-4 xl:col-start-1">
      <Panel title={`Fotos do produto · ${media.photos.length} de 5`}>
        <ProductMedia value={media} change={setMedia} busy={saving} section="photos" />
      </Panel>
      <Panel title="Preço e estoque">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label="Preço de venda (R$)">
            <TextInput id="product-price" inputMode="decimal" value={draft.price} onChange={event => patch({ price: event.target.value })} placeholder="29,90" />
          </Field>
          <Field label="Preço promocional (R$)">
            <TextInput id="product-sale" inputMode="decimal" value={draft.sale} onChange={event => patch({ sale: event.target.value })} placeholder="Opcional" />
          </Field>
          {trackVariants ? <p className="col-span-2 text-sm">{totalStock} disponíveis nas variações</p> :
            <Field label="Estoque">
              <div className="flex items-center rounded-md border border-blush-200">
                <button type="button" aria-label="Diminuir estoque" className="min-h-9 min-w-8" onClick={() => patch({ stock: String(Math.max(0, (Number(draft.stock) || 0) - 1)) })}>−</button>
                <TextInput id="product-stock" inputMode="numeric" className="min-w-0 text-center" value={draft.stock} onChange={event => patch({ stock: event.target.value })} />
                <button type="button" aria-label="Aumentar estoque" className="min-h-9 min-w-8" onClick={() => patch({ stock: String(Math.min(1000000, (Number(draft.stock) || 0) + 1)) })}>+</button>
              </div>
            </Field>}
          <Field label="SKU / Código do produto"><TextInput maxLength={40} value={draft.sku} placeholder="Gerado ao salvar" onChange={event => patch({ sku: event.target.value })} /></Field>
        </div>
      </Panel>
      <Panel title="Variações">
        <ProductMedia value={media} change={setMedia} busy={saving} section="variants" />
        {hasOptions && (
          <section className="mt-6 border-t border-blush-100 pt-5" aria-label="Estoque por variação">
            <Check label="Controlar estoque por variação" checked={separateStock} onChange={setSeparateStock} />
            {trackVariants ? (
              <>
                <p className="my-3 text-sm text-ink-500">Informe o saldo disponível de cada combinação. Zero deixa a combinação indisponível na loja.</p>
                {!combinations.length && <p className="text-sm text-ink-700">Complete os nomes e as opções. O limite é de 100 combinações.</p>}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {combinations.map(selection => {
                    const key = variantKey(selection);
                    return (
                      <Field key={key} label={selection.map(pair => pair.join(': ')).join(' · ')}>
                        <TextInput type="number" min={0} max={1_000_000} value={variantQuantities.get(key) ?? '0'}
                          onChange={event => {
                            const quantity = event.target.value;
                            setVariantQuantities(previous => new Map(previous).set(key, quantity));
                          }} />
                      </Field>
                    );
                  })}
                </div>
                {Number(product?.unallocatedStock ?? 0) > 0 && (
                  <div className="mt-4 max-w-sm">
                    <Field label="Unidades sem variação atribuída" hint="Confira as devoluções e distribua o saldo entre as combinações antes de colocá-lo à venda.">
                      <TextInput type="number" min={0} value={unallocated} onChange={event => setUnallocated(event.target.value)} />
                    </Field>
                  </div>
                )}
              </>
            ) : <p className="mt-2 text-sm text-ink-500">Todas as opções compartilham o saldo geral do produto.</p>}
          </section>
        )}
      </Panel>


      {saved ? <p className="text-sm text-ink-700">{saved}</p> : null}
      </div>
      </fieldset>
      {product && changes.data ? (
        <Panel title="Histórico">
          {changes.data.data.length === 0 ? <p className="text-sm text-ink-500">Ainda não há alterações.</p> : null}
          <ul className="space-y-2 text-sm">
            {changes.data.data.map((change) => (
              <li key={change.id}>
                <span className="text-ink-500">{new Date(change.createdAt).toLocaleString('pt-BR')} · </span>
                {change.summary}
                {change.actorName ? <span className="text-ink-500"> ({change.actorName})</span> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <div className={`sticky bottom-0 z-10 space-y-2 border-t border-blush-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:flex sm:items-center sm:justify-end sm:gap-4 sm:space-y-0 ${error ? '' : 'xl:hidden'}`}>
        {error && <div ref={errorRef} tabIndex={-1}><Notice>{error}</Notice></div>}
        <button type="submit" className="btn-cart min-h-11 sm:w-auto sm:px-6 xl:hidden" disabled={saving}>
          {saving ? 'Salvando…' : product ? 'Salvar alterações' : 'Cadastrar produto'}
        </button>
      </div>
    </form>
  );
}
