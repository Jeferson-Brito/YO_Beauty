import { useToastFeedback } from '../../components/feedback/Toast';
import { isSponsoredPlacement, sponsoredPlacements, SponsoredBanner } from '../../components/catalog/SponsoredBanner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Hero, PromoBanner } from '../HomePage';
import { useHome } from '../../context/ShopContext';
import { useEffect, useRef, useState } from 'react';
import { ApiError, apiGet, apiSend, apiUpload } from '../../services/api';
import type { AdminBanner } from '../../types/admin';
import type { DataResponse } from '../../types/catalog';
import { Field, Notice, PageHeader, Select, TextInput } from './ui';

type Draft = {
  id?: string;
  title: string;
  subtitle: string;
  eyebrow: string;
  altText: string;
  buttonText: string;
  buttonUrl: string;
  position: string;
  active: boolean;
  sortOrder: string;
  imageUrl: string | null;
};

const empty: Draft = {
  title: '',
  subtitle: '',
  eyebrow: '',
  altText: '',
  buttonText: '',
  buttonUrl: '',
  position: 'hero',
  active: true,
  sortOrder: '1',
  imageUrl: null,
};

const positions: Record<string, string> = {
  hero: 'Principal · Topo da página',
  'promo-left': 'Kits · Final à esquerda',
  'promo-right': 'Lançamentos · Final à direita',
  ...sponsoredPlacements,
};

function BannerPreview({ draft, list }: { draft: Draft; list: AdminBanner[] }) {
  const theme = useHome().data?.data.store.theme ?? 'rosa';
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 1200));
    if (frame.current) observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const candidate = { ...draft, id: draft.id ?? 'preview', sortOrder: Number(draft.sortOrder) };
  const slot = (position: string) => draft.position === position ? candidate :
    list.find(b => b.id !== draft.id && b.position === position && b.active);
  if (isSponsoredPlacement(draft.position)) {
    return <div className="rounded-2xl border border-blush-200 bg-white p-3">
      <p className="mb-2 text-sm font-semibold">{positions[draft.position]}</p>
      {candidate.buttonUrl ? <div inert className={draft.position === 'ad-product-top' ? 'ml-auto max-w-md' : ''}>
        <SponsoredBanner banner={candidate} compact={draft.position === 'ad-product-top'} />
      </div> : <p className="text-sm text-ink-500">Informe o link de destino para ver a prévia do anúncio.</p>}
    </div>;
  }
  const left = slot('promo-left');
  const right = slot('promo-right');
  return <div className="rounded-2xl border border-blush-200 bg-white p-3">
    <p className="mb-2 text-sm font-semibold">Prévia da página inicial</p>
    <div ref={frame} className="[contain:inline-size] overflow-hidden rounded-xl bg-blush-50" data-theme={theme}>
      <div inert className="boutique theme-preview" style={{ zoom: scale, width: 1200, padding: 20 }}>
        <div className="mb-4 flex items-center justify-between rounded-xl bg-white px-7 py-3">
          <img src="/brand/logo-horizontal.png" alt="" width="145" />
          <span className="h-9 w-1/2 rounded-full bg-blush-100" />
          <span className="text-2xl">Minha conta　♡</span>
        </div>
        <div className={draft.position === 'hero' ? 'rounded-3xl ring-4 ring-magenta-500' : 'opacity-50'}>
          <Hero banner={slot('hero')} />
        </div>
        <p className="py-8 text-center text-3xl text-ink-500">Categorias e produtos</p>
        <div className={left && right ? 'grid grid-cols-2 gap-5' : 'grid'}>
          {left && <div className={draft.position === 'promo-left' ? 'rounded-3xl ring-4 ring-magenta-500' : 'opacity-50'}><PromoBanner banner={left} align="left" /></div>}
          {right && <div className={draft.position === 'promo-right' ? 'rounded-3xl ring-4 ring-magenta-500' : 'opacity-50'}><PromoBanner banner={right} align="right" /></div>}
        </div>
      </div>
    </div>
    <p className="mt-3 text-xs leading-5 text-ink-700">{!draft.active ? 'Este banner está inativo. Ative e salve para exibi-lo.' :
      draft.position === 'hero' ? 'O destaque fica logo abaixo do menu, antes das categorias.' :
      'Este banner fica depois dos produtos. Quando há só uma promoção, ela ocupa a largura toda.'}</p>
  </div>;
}

export function BannersPage() {
  const queryClient = useQueryClient();
  const banners = useQuery({
    queryKey: ['admin', 'banners'],
    queryFn: () => apiGet<DataResponse<AdminBanner[]>>('/api/admin/banners'),
  });
  const [draft, setDraft] = useState<Draft>(empty);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  useToastFeedback(error, 'warning');
  const [saved, setSaved] = useState('');
  useToastFeedback(saved, 'success');
  const [saving, setSaving] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => {
    if (!file) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (creating || draft.id || !banners.data) return;
    const main = banners.data.data.find(b => b.position === 'hero' && b.active)
      ?? banners.data.data.find(b => b.position === 'hero');
    if (main) edit(main);
    else create('hero');
  }, [banners.data, creating, draft.id]);

  function create(position: string) {
    setCreating(true);
    setFile(null);
    setDraft({ ...empty, position, title: position === 'hero' ? 'Yo Beauty' : '' });
    setError('');
    setSaved('');
  }

  function edit(banner: AdminBanner) {
    setFile(null);
    setCreating(false);
    setDraft({
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle,
      eyebrow: banner.eyebrow,
      altText: banner.altText,
      buttonText: banner.buttonText ?? '',
      buttonUrl: banner.buttonUrl ?? '',
      position: banner.position,
      active: banner.active,
      sortOrder: String(banner.sortOrder),
      imageUrl: banner.imageUrl,
    });
    setError('');
    setSaved('');
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
    await queryClient.invalidateQueries({ queryKey: ['home'] });
  }

  async function save() {
    if (saving) return;
    if (draft.active && occupied) {
      setError('Posição ocupada. Edite o banner publicado ou escolha outra posição.');
      return;
    }
    if (draft.active && isSponsoredPlacement(draft.position) && !draft.buttonUrl.trim()) {
      setError('Informe o link de destino para publicar o anúncio.');
      return;
    }
    if (draft.title.trim().length < 2) {
      setError('Preencha o título com pelo menos dois caracteres.');
      return;
    }
    setSaving(true);
    setError('');
    setSaved('');
    const body = {
      title: draft.title,
      subtitle: draft.subtitle,
      eyebrow: draft.eyebrow,
      altText: draft.altText,
      buttonText: draft.buttonText || null,
      buttonUrl: draft.buttonUrl || null,
      position: draft.position,
      active: draft.active,
      sortOrder: Number(draft.sortOrder) || 0,
      imageUrl: file ? undefined : draft.imageUrl,
    };
    try {
      const result = draft.id
        ? await apiSend<DataResponse<AdminBanner>>('/api/admin/banners/' + draft.id, 'PATCH', body)
        : await apiSend<DataResponse<AdminBanner>>('/api/admin/banners', 'POST', body);
      const banner = result.data;
      setDraft(current => ({ ...current, id: banner.id, imageUrl: banner.imageUrl }));
      setCreating(false);
      if (file) {
        try {
          const uploaded = await apiUpload<DataResponse<{ imageUrl: string }>>('/api/admin/banners/' + banner.id + '/image', file);
          setDraft(current => ({ ...current, imageUrl: uploaded.data.imageUrl }));
          setFile(null);
        } catch (caught) {
          setError('Dados salvos, mas a foto não foi aplicada. ' + (caught instanceof ApiError ? caught.message : 'Tente enviar novamente.'));
          await refresh();
          return;
        }
      }
      setSaved(draft.active ? 'Banner salvo em ' + positions[draft.position] + '.' : 'Banner salvo como inativo.');
      await refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!draft.id || saving) return;
    setSaving(true);
    try {
      await apiSend(`/api/admin/banners/${draft.id}`, 'DELETE');
      await refresh();
      setCreating(false);
      setFile(null);
      setDraft(empty);
      setSaved('Banner excluído.');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível excluir.');
    } finally {
      setSaving(false);
    }
  }

  const list = banners.data?.data ?? [];
  const published = list.find(b => b.active && b.position === draft.position);
  const occupied = published && published.id !== draft.id;
  const image = file ? previewUrl : draft.imageUrl;

  function placement(position: string) {
    const items = list.filter(b => b.position === position);
    return <div key={position} className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold">{positions[position]}</h3>
      {items.map(banner => <button type="button" key={banner.id}
        aria-pressed={draft.id === banner.id} onClick={() => edit(banner)}
        className="flex w-full items-center gap-3 rounded-xl border border-blush-200 bg-white p-3 text-left aria-pressed:border-magenta-600 aria-pressed:bg-blush-50">
        {banner.imageUrl && <img src={banner.imageUrl} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" />}
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{banner.title}</span>
          <span className="text-xs text-ink-500">{!banner.active ? 'Inativo' : items.find(b => b.active)?.id === banner.id ? 'Na loja' : 'Outra publicação tem prioridade'}</span>
        </span>
      </button>)}
      <button type="button" className="text-link text-sm" onClick={() => create(position)}>
        {isSponsoredPlacement(position) ? '+ Criar anúncio' : position === 'hero' ? '+ Criar banner principal' : '+ Criar promoção'}
      </button>
    </div>;
  }

  return (
    <div>
      <PageHeader
        title="Banners"
        hint="Escolha onde o banner deve aparecer. Confira a prévia antes de salvar."
      />
      {banners.isError ? <div className="mb-4"><Notice>Não foi possível carregar os banners.</Notice><button type="button" className="admin-secondary-button mt-2" onClick={() => void banners.refetch()}>Tentar novamente</button></div> : null}
      <fieldset disabled={saving || !banners.data} className="min-w-0 space-y-5">
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="rounded-2xl border border-blush-200 bg-white p-4">
            <h2 className="mb-3 text-lg font-semibold">Banner principal</h2>
            {placement('hero')}
          </section>
          <section className="rounded-2xl border border-blush-200 bg-white p-4 lg:col-span-2">
            <h2 className="mb-3 text-lg font-semibold">Banners promocionais</h2>
            <div className="grid gap-4 sm:grid-cols-2">{placement('promo-left')}{placement('promo-right')}</div>
          </section>
        </div>
        <section className="rounded-2xl border border-blush-200 bg-white p-4">
          <h2 className="mb-3 text-lg font-semibold">Anúncios patrocinados</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.keys(sponsoredPlacements).map(placement)}
          </div>
        </section>
      {draft.id || creating ? (
        <section className="admin-panel rounded-[1.75rem] border border-blush-200 bg-white p-5 shadow-sm sm:p-6"
          onChangeCapture={() => { setSaved(''); setError(''); }}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="admin-editor-title">{draft.title.trim() || 'Novo banner'}</h2>
              <p className="mt-1 text-sm text-ink-500">{positions[draft.position] ?? 'Posição'}</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {draft.id ? <button type="button" className="text-sm text-magenta-700" onClick={() => void remove()}>Excluir</button> : null}
              {creating ? <button type="button" className="text-sm text-ink-500" onClick={() => { setCreating(false); setFile(null); setDraft(empty); }}>Cancelar</button> : null}
              <button type="button" className="btn-cart w-auto shrink-0 px-6 disabled:opacity-60" disabled={saving} onClick={() => void save()}>{saving ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </div>
          {error && <div role="alert" className="mb-4"><Notice>{error}</Notice></div>}
          {saved && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{saved}</p>}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <Field label="Onde vai aparecer?">
              <Select value={draft.position} onChange={event => setDraft({ ...draft, position: event.target.value })}>
                {Object.entries(positions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </Select>
            </Field>
            {draft.active && occupied && <Notice>Esta posição já tem “{published.title}”. Edite esse banner ou desative-o antes de publicar outro no mesmo lugar.</Notice>}
          <label className="mb-4 block cursor-pointer overflow-hidden rounded-[1.5rem] border border-dashed border-blush-200 bg-blush-50">
            {image ? <img src={image} alt="" className="h-44 w-full object-contain" /> : <span className="grid h-36 place-items-center px-4 text-center text-sm text-ink-500">Sem imagem, a vitrine usa a composição da marca. Clique para enviar.</span>}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              aria-label="Enviar imagem do banner"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) setFile(file);
              }}
            />
          </label>
          {file && <p className="text-sm text-ink-700">Foto selecionada. Clique em Salvar para enviá-la.</p>}
          {image ? (
            <button type="button" className="mb-4 text-sm text-magenta-700" onClick={() => { setFile(null); setSaved(''); if (!file) setDraft({ ...draft, imageUrl: null }); }}>
              {file ? 'Desfazer seleção' : 'Remover imagem ao salvar'}
            </button>
          ) : null}
          </div>
          <BannerPreview draft={{ ...draft, imageUrl: image }} list={list} />
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={draft.position === 'hero' ? 'Nome do banner no painel' : 'Título'}>
              <TextInput value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </Field>
            <Field label="Linha de cima">
              <TextInput value={draft.eyebrow} onChange={(event) => setDraft({ ...draft, eyebrow: event.target.value })} />
            </Field>
            <Field label="Subtítulo">
              <TextInput value={draft.subtitle} onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })} />
            </Field>

            <Field label="Texto do botão">
              <TextInput value={draft.buttonText} onChange={(event) => setDraft({ ...draft, buttonText: event.target.value })} />
            </Field>
            <Field label="Link do botão">
              <TextInput value={draft.buttonUrl} onChange={(event) => setDraft({ ...draft, buttonUrl: event.target.value })} />
            </Field>
            <Field label="Texto alternativo da imagem">
              <TextInput value={draft.altText} onChange={(event) => setDraft({ ...draft, altText: event.target.value })} />
            </Field>
            <div className="flex items-end">
              <button type="button" aria-pressed={draft.active} onClick={() => { setSaved(''); setError(''); setDraft({ ...draft, active: !draft.active }); }} className={`rounded-full px-4 py-2 text-sm font-medium ${draft.active ? 'bg-magenta-600 text-white' : 'border border-blush-200 text-ink-500'}`}>
                {draft.active ? 'Ativo' : 'Inativo'}
              </button>
            </div>
          </div>
        </section>
      ) : null}
      </fieldset>
    </div>
  );
}
