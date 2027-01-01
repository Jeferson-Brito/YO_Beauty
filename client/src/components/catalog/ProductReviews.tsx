import { notify, useToastFeedback } from '../feedback/Toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Ellipsis, SlidersHorizontal, Star, ThumbsUp, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { ApiError, apiGet, apiSend, apiSendForm } from '../../services/api';
import type { DataResponse, ProductReview, ProductReviews as ReviewsPayload, ReviewSummary } from '../../types/catalog';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' });

export function StarRow({ value, label, size = 18 }: { value: number; label: string; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const amount = Math.max(0, Math.min(1, value - (star - 1)));
        return (
          <span key={star} className="relative inline-block" style={{ width: size, height: size }}>
            <Star size={size} className="text-blush-200" fill="currentColor" />
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${amount * 100}%` }}>
              <Star size={size} className="absolute top-0 left-0 text-gold-500" fill="currentColor" />
            </span>
          </span>
        );
      })}
    </span>
  );
}

function StarPicker({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Nota de 1 a 5 estrelas" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} ${star === 1 ? 'estrela' : 'estrelas'}`}
          onMouseEnter={() => setHover(star)}
          onFocus={() => setHover(star)}
          onClick={() => onChange(star)}
          className={`grid size-11 shrink-0 place-items-center ${shown >= star ? 'text-gold-500' : 'text-blush-200'}`}
        >
          <Star size={22} fill={shown >= star ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

export function CompactProductRating({ summary, className = '' }: { summary: ReviewSummary; className?: string }) {
  const { average, count } = summary;
  const score = average?.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const label = count === 1 ? '1 avaliação' : count.toLocaleString('pt-BR') + ' avaliações';

  return (
    <span className={`inline-flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-ink-500 ${className}`}>
      {score && <span className="font-semibold text-ink-900" aria-label={'Média ' + score + ' de 5'}>{score}</span>}
      <StarRow value={average ?? 0} size={14} label={score ? 'Nota ' + score + ' de 5' : 'Sem nota'} />
      <span aria-label={label}>({count.toLocaleString('pt-BR')})</span>
    </span>
  );
}

function useReviews(slug: string) {
  const { user, authLoading } = useShop();
  return useQuery({
    queryKey: ['reviews', slug, user?.id ?? 'guest'],
    enabled: Boolean(slug) && !authLoading,
    queryFn: () => apiGet<DataResponse<ReviewsPayload>>(`/api/products/${slug}/reviews`),
  });
}

export function ProductReviewSummary({ slug, cardSummary }: { slug: string; cardSummary?: ReviewSummary }) {
  const reviews = useReviews(slug);
  const summary = reviews.data?.data.summary ?? cardSummary;
  if (summary && cardSummary) {
    return <CompactProductRating summary={summary} className="mt-3" />;
  }
  if (!summary) return null;
  if (summary.count === 0 || summary.average == null) {
    return <p className="mt-3 text-sm text-ink-500">Ainda sem avaliações</p>;
  }
  const label = `Nota ${summary.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} de 5, ${summary.count} ${summary.count === 1 ? 'avaliação' : 'avaliações'}`;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-700">
      <StarRow value={summary.average} label={label} />
      <span className="font-semibold text-ink-900">
        {summary.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
      </span>
      <span>
        ({summary.count} {summary.count === 1 ? 'avaliação' : 'avaliações'})
      </span>
    </p>
  );
}

function placeReviewPopover(event: SyntheticEvent<HTMLDetailsElement>) {
  const popover = event.currentTarget;
  delete popover.dataset.placement;
  popover.style.removeProperty('--review-popover-max-height');
  if (!popover.open) return;

  const panel = popover.querySelector('.review-popover-panel');
  const toggle = popover.querySelector('summary');
  if (!panel || !toggle) return;
  const trigger = toggle.getBoundingClientRect();
  const menu = panel.getBoundingClientRect();
  const consent = document.querySelector('[data-visit-consent]')?.getBoundingClientRect();
  const bottom = Math.min(window.innerHeight, consent?.top ?? window.innerHeight);

  const headerBottom = document.querySelector('.store-header')?.getBoundingClientRect().bottom ?? 0;
  const spaceAbove = trigger.top - Math.max(0, headerBottom) - 8;
  const spaceBelow = bottom - trigger.bottom - 8;
  const openAbove = menu.height > spaceBelow && spaceAbove > spaceBelow;
  if (openAbove) popover.dataset.placement = 'above';
  popover.style.setProperty('--review-popover-max-height', Math.max(52, openAbove ? spaceAbove : spaceBelow) + 'px');
}

function closeReviewPopoverOnLeave(event: PointerEvent<HTMLDetailsElement>) {
  if (event.pointerType === 'mouse') event.currentTarget.open = false;
}

function closeReviewPopoverOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== 'Escape' || !event.currentTarget.open) return;
  event.preventDefault();
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary')?.focus();
}

export function ProductReviews({ slug }: { slug: string }) {
  const { user } = useShop();
  const queryClient = useQueryClient();
  const reviews = useReviews(slug);
  const payload = reviews.data?.data;
  const { hash } = useLocation();
  useEffect(() => {
    if (hash !== '#avaliacoes') return;
    const frame = requestAnimationFrame(() => document.getElementById('avaliacoes')?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [slug, hash]);
  const [filter, setFilter] = useState('all');
  const [visible, setVisible] = useState(4);
  const entries = (payload?.reviews ?? []).filter(review => filter === 'all' || review.rating === Number(filter));
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  useToastFeedback(error, 'warning');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState<ProductReview | null>(null);
  const [, refreshTime] = useState(0);
  const admin = user?.role === 'ADMIN';
  const now = Date.now();
  const deadline = (review: ProductReview) => Date.parse(review.createdAt) + 24 * 60 * 60 * 1000;
  const canEdit = (review: ProductReview) => review.mine && (admin || now < deadline(review));
  const canDelete = (review: ProductReview) => admin || canEdit(review);
  const nextExpiry = Math.min(...(payload?.reviews ?? []).filter(review => review.mine && deadline(review) > now).map(deadline));
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const reviewSection = useRef<HTMLElement>(null);
  const popoverGroup = 'review-popovers-' + slug;

  useEffect(() => {
    function closeOutside(event: globalThis.PointerEvent) {
      if (!(event.target instanceof Node)) return;
      reviewSection.current?.querySelectorAll<HTMLDetailsElement>('details.review-popover[open]').forEach(popover => {
        if (!popover.contains(event.target as Node)) popover.open = false;
      });
    }
    document.addEventListener('pointerdown', closeOutside, true);
    return () => document.removeEventListener('pointerdown', closeOutside, true);
  }, []);

  useEffect(() => {
    if (admin || !Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => refreshTime(value => value + 1), Math.max(1, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [admin, nextExpiry]);

  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photoDialog = useRef<HTMLDialogElement>(null);
  const retained = (editing?.photos ?? []).filter(url => !removedPhotos.includes(url));
  const media = (payload?.reviews ?? []).flatMap(review =>
    (review.photos ?? []).map((url, index) => ({ url, rating: review.rating, key: review.id + '-' + index })),
  );
  const currentPhoto = media[photoIndex];
  const summary = payload?.summary;
  const distribution = summary?.distribution ?? [];

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);

  function openPhoto(key: string) {
    const index = media.findIndex(photo => photo.key === key);
    if (index < 0) return;
    setPhotoIndex(index);
    photoDialog.current?.showModal();
  }

  function addPhotos(selected: File[]) {
    setError('');
    if (selected.length + retained.length + files.length > 3) {
      setError('Anexe até três fotos por avaliação.');
      return;
    }
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024)) {
      setError('Escolha fotos JPG, PNG ou WebP de até 4 MB cada.');
      return;
    }
    setFiles(previous => [...previous, ...selected]);
  }

  function clearDraft() {
    setEditing(null);
    setRating(0);
    setComment('');
    setFiles([]);
    setRemovedPhotos([]);
  }

  function startReview() {
    clearDraft();
    setError('');
    setSuccess('');
    reviewDialog.current?.showModal();
  }

  function startEditing(review: ProductReview) {
    setError('');
    setSuccess('');
    setFiles([]);
    setRemovedPhotos([]);
    setRating(review.rating);
    setComment(review.comment);
    setEditing(review);
    reviewDialog.current?.showModal();
  }

  function refreshRatings() {
    return Promise.all([['reviews', slug], ['home'], ['products'], ['category'], ['product', slug]].map(
      queryKey => queryClient.invalidateQueries({ queryKey }),
    ));
  }

  const save = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.set('rating', String(rating));
      form.set('comment', comment.trim());
      form.set('keepPhotos', retained.join(','));
      files.forEach(file => form.append('photos', file));
      const path = '/api/products/' + slug + '/reviews';
      return apiSendForm(editing ? path + '/' + editing.id : path, editing ? 'PATCH' : 'POST', form);
    },
    onSuccess: async () => {
      setError('');
      setSuccess('Sua avaliação foi salva.');
      notify('Sua avaliação foi salva.');
      reviewDialog.current?.close();
      clearDraft();
      await refreshRatings();
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível publicar a avaliação.');
    },
  });

  const remove = useMutation({
    mutationFn: (reviewId: string) => apiSend(`/api/products/${slug}/reviews/${reviewId}`, 'DELETE'),
    onSuccess: async (_data, reviewId) => {
      if (editing?.id === reviewId) clearDraft();
      deleteDialog.current?.close();
      setSuccess('Avaliação excluída.');
      notify('Avaliação excluída.');
      await refreshRatings();
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : 'Não foi possível excluir a avaliação.';
      notify(message, 'warning');
    },
  });

  const vote = useMutation({
    mutationFn: (review: ProductReview) => apiSend('/api/products/' + slug + '/reviews/' + review.id + '/helpful', 'PUT', { helpful: !review.helpful }),
    onSuccess: async (_data, review) => {
      await queryClient.invalidateQueries({ queryKey: ['reviews', slug] });
      notify(review.helpful ? 'Voto removido.' : 'Avaliação marcada como útil.', 'info');
    },
    onError: error => notify(error instanceof ApiError ? error.message : 'Não foi possível registrar o voto.', 'warning'),
  });

  function publish() {
    setSuccess('');
    if (editing && !canEdit(editing)) {
      setError('O prazo para editar esta avaliação terminou.');
      return;
    }
    if (rating < 1) {
      setError('Escolha de 1 a 5 estrelas.');
      return;
    }
    if (comment.trim().length < 2) {
      setError('Escreva um comentário.');
      return;
    }
    save.mutate();
  }

  return (
    <section ref={reviewSection} id="avaliacoes" className="product-reviews mt-10 rounded-3xl border border-blush-200 bg-white p-4 sm:p-7" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="type-section">Opiniões do produto</h2>
      <div className="mt-5 grid min-w-0 items-start gap-7 lg:grid-cols-[minmax(240px,.85fr)_minmax(0,1.7fr)]">
      <div className="min-w-0 rounded-2xl bg-blush-50 p-4 sm:p-5">
        <h3 className="font-semibold">Nota dos clientes</h3>
        <div className="mt-3 flex items-center gap-3">
          <span className="text-4xl font-semibold tracking-tight text-magenta-700">{summary?.average == null ? '—' : summary.average.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
          <div className="min-w-0">
            <StarRow value={summary?.average ?? 0} label={summary?.average == null ? 'Sem nota' : 'Nota ' + summary.average + ' de 5'} />
            <p className="text-xs text-ink-700">{summary?.count ?? 0} {summary?.count === 1 ? 'avaliação' : 'avaliações'}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-2">
          {[5, 4, 3, 2, 1].map(star => {
            const count = distribution.find(group => group.rating === star)?.count ?? 0;
            return (
              <div key={star} className="flex items-center gap-2 text-xs text-ink-700" aria-label={star + ' estrelas: ' + count + ' avaliações'}>
                <span className="w-4">{star}★</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-blush-200">
                  <span className="block h-full rounded-full bg-magenta-700" style={{ width: (summary?.count ? count / summary.count * 100 : 0) + '%' }} />
                </span>
                <span className="w-6 text-right">{count}</span>
              </div>
            );
          })}
        </div>

        <button type="button" className="btn-cart mt-5 min-h-11" onClick={startReview}>Criar avaliação</button>
        {error && !reviewDialog.current?.open && <p role="alert" className="mt-3 text-sm text-magenta-700">{error}</p>}
      {success && <p role="status" className="mt-3 text-sm text-emerald-800">{success}</p>}

      </div>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Opiniões</h3>
          {Boolean(payload?.reviews.length) && (
            <details name={popoverGroup} className="review-popover" onToggle={placeReviewPopover} onPointerLeave={closeReviewPopoverOnLeave} onKeyDown={closeReviewPopoverOnEscape}>
              <summary className="review-icon-button" aria-label="Filtrar avaliações por nota">
                <SlidersHorizontal size={18} aria-hidden />
                {filter !== 'all' && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-magenta-600" aria-hidden />}
              </summary>
              <div className="review-popover-panel">
                {['all', '5', '4', '3', '2', '1'].map(value => (
                  <button key={value} type="button" aria-pressed={filter === value} onClick={event => {
                    setFilter(value);
                    setVisible(4);
                    event.currentTarget.closest('details')?.removeAttribute('open');
                  }}>{value === 'all' ? 'Todas as notas' : value + (value === '1' ? ' estrela' : ' estrelas')}</button>
                ))}
              </div>
            </details>
          )}
        </div>
        {reviews.isPending && <p className="mt-3 text-sm">Carregando avaliações…</p>}
        {reviews.isError && <button type="button" className="page-button mt-3" onClick={() => void reviews.refetch()}>Tentar carregar novamente</button>}
        {Boolean(payload?.reviews.length) && (
          <>
            {payload && payload.summary.count > payload.reviews.length && (
              <p className="mt-2 text-sm text-ink-500">Mostrando as {payload.reviews.length} avaliações mais recentes antes dos filtros.</p>
            )}
          </>
        )}
        <ul className="mt-4 space-y-3">
        {entries.slice(0, visible).map((review) => (
          <li key={review.id} className="border-t border-blush-200 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink-900">{review.authorName}</p>
                <p className="text-xs text-ink-500">{dateFormat.format(new Date(review.createdAt))}{review.edited && <span> · Editado</span>}</p>
              </div>
              <div className="flex items-center gap-2">
                <StarRow value={review.rating} label={`${review.rating} de 5 estrelas`} />
                {(canEdit(review) || canDelete(review)) && (
                  <details name={popoverGroup} className="review-popover" onToggle={placeReviewPopover} onPointerLeave={closeReviewPopoverOnLeave} onKeyDown={closeReviewPopoverOnEscape}>
                    <summary className="review-icon-button" aria-label={`Ações da avaliação de ${review.authorName}`}><Ellipsis size={20} aria-hidden /></summary>
                    <div className="review-popover-panel">
                      {canEdit(review) && (
                        <button type="button" onClick={event => {
                          event.currentTarget.closest('details')?.removeAttribute('open');
                          startEditing(review);
                        }}>Editar</button>
                      )}
                      {canDelete(review) && (
                        <button type="button" disabled={remove.isPending} onClick={event => {
                          event.currentTarget.closest('details')?.removeAttribute('open');
                          setError(''); setSuccess(''); setDeleteId(review.id); deleteDialog.current?.showModal();
                        }}>Excluir</button>
                      )}
                    </div>
                  </details>
                )}
              </div>
            </div>
            {!!review.photos?.length && <div className="mt-3 flex flex-wrap gap-2">
              {review.photos.map((url, index) => (
                <button type="button" key={url} aria-label={`Ampliar foto ${index + 1} do comentário de ${review.authorName}`} onClick={() => openPhoto(review.id + '-' + index)}>
                  <img src={url} alt="" loading="lazy" className="size-20 rounded-xl object-cover sm:size-24" />
                </button>
              ))}
            </div>}
            <p className="mt-3 break-words whitespace-pre-line text-sm leading-6 text-ink-700">{review.comment}</p>
            <button type="button" aria-pressed={Boolean(review.helpful)} disabled={review.mine || vote.isPending} className="review-helpful" onClick={() => vote.mutate(review)}>
              Útil <ThumbsUp size={15} aria-hidden /> <span>{review.helpfulCount ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
      {payload && entries.length === 0 && (
        <p className="mt-4 text-sm text-ink-500">{payload.reviews.length ? 'Nenhuma avaliação com essa nota.' : 'Este produto ainda não recebeu avaliações.'}</p>
      )}
      {entries.length > visible && (
        <button type="button" className="page-button mt-4" onClick={() => setVisible(count => count + 4)}>Mostrar mais avaliações</button>
      )}
      </div>
      </div>
      <dialog ref={deleteDialog} className="review-dialog" role="alertdialog" aria-labelledby="review-delete-title" aria-describedby="review-delete-description"
        onCancel={event => { if (remove.isPending) event.preventDefault(); }} onClose={() => setDeleteId(null)}>
        <header className="review-dialog-heading">
          <h3 id="review-delete-title" className="text-lg font-semibold">Excluir avaliação?</h3>
        </header>
        <div className="p-4">
          <p id="review-delete-description" className="text-sm leading-6 text-ink-700">O comentário e as fotos anexadas serão removidos.</p>
          <div className="review-dialog-actions">
            <button type="button" autoFocus className="page-button" disabled={remove.isPending} onClick={() => deleteDialog.current?.close()}>Manter avaliação</button>
            <button type="button" className="btn-cart" disabled={!deleteId || remove.isPending} onClick={() => { if (deleteId) remove.mutate(deleteId); }}>
              {remove.isPending ? 'Excluindo…' : 'Excluir avaliação'}
            </button>
          </div>
        </div>
      </dialog>
      <dialog ref={reviewDialog} className="review-dialog" aria-labelledby="review-dialog-title"
        onCancel={event => { if (save.isPending) event.preventDefault(); }}
        onClose={() => { clearDraft(); setError(''); }}>
        <header className="review-dialog-heading">
          <h3 id="review-dialog-title" className="text-xl font-semibold">{editing ? 'Editar avaliação' : 'Criar avaliação'}</h3>
          <button type="button" className="review-icon-button" aria-label="Fechar formulário de avaliação" disabled={save.isPending} onClick={() => reviewDialog.current?.close()}>
            <X size={20} aria-hidden />
          </button>
        </header>
      {payload?.canReview ? (
        <form
          className="review-dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            publish();
          }}
        >
          {(!user || user.role === 'ADMIN') && <p className="mt-1 text-xs text-ink-700">Sua avaliação aparecerá como {user ? 'Equipe Yo Beauty' : 'Cliente visitante'}.</p>}
          <div className="review-dialog-stars">
            <p className="text-sm font-semibold">Qual nota você dá ao produto?</p>
            <StarPicker value={rating} onChange={setRating} />
          </div>
          <label className="mt-4 block text-sm text-ink-700">
            Comentário
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={600}
              rows={4}
              placeholder="Conte o que achou, um elogio ou como foi usar."
              className="mt-1 w-full rounded-2xl border border-blush-200 bg-white px-4 py-3 text-sm outline-none focus:border-magenta-400"
            />
          </label>
          <p className="mt-1 text-right text-xs text-ink-500">{comment.length}/600</p>
          <div className="mt-3">
            <label className="text-sm font-medium" htmlFor="review-photos">Fotos do produto (opcional)</label>
            <input id="review-photos" type="file" className="mt-2 block w-full text-xs file:mr-2 file:cursor-pointer file:rounded-full file:border-0 file:bg-blush-100 file:px-3 file:py-2 file:text-magenta-700"
              accept="image/jpeg,image/png,image/webp" multiple disabled={save.isPending || retained.length + files.length >= 3}
              onChange={event => { addPhotos(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
            <p className="mt-1 text-xs text-ink-500">Até 3 fotos de 4 MB cada. As fotos ficam públicas. Evite incluir dados pessoais.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...retained, ...previews].map((url, index) => (
                <div className="relative" key={url}>
                  <img src={url} alt={`Foto anexada ${index + 1}`} className="size-16 rounded-xl object-cover" />
                  <button type="button" className="absolute top-0 right-0 grid size-8 place-items-center rounded-full bg-white/95 text-ink-900"
                    aria-label={`Remover foto ${index + 1}`} disabled={save.isPending} onClick={() => {
                      if (index < retained.length) setRemovedPhotos(previous => [...previous, url]);
                      else setFiles(previous => previous.filter((_, i) => i !== index - retained.length));
                    }}><X size={15} aria-hidden /></button>
                </div>
              ))}
            </div>
          </div>
          {error ? <p role="alert" className="mt-2 text-sm text-magenta-700">{error}</p> : null}
          <div className="review-dialog-actions">
            <button type="button" className="page-button" disabled={save.isPending} onClick={() => reviewDialog.current?.close()}>Cancelar</button>
            <button type="submit" className="btn-cart" disabled={save.isPending || Boolean(editing && !canEdit(editing))}>
            {editing ? 'Salvar edição' : 'Publicar avaliação'}
          </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 border-t border-blush-200 pt-4 text-sm leading-6 text-ink-700">
          {reviews.isPending ? <p role="status">Verificando se você pode avaliar…</p> : reviews.isError ? (
            <button type="button" className="page-button" onClick={() => void reviews.refetch()}>Tentar novamente</button>
          ) : <p>Comprou sem conta? Você pode avaliar pelo mesmo navegador em que fez o pedido.</p>}
          <Link to="/pedidos" className="text-link mt-1 inline-flex min-h-11 items-center font-semibold">Ver meus pedidos</Link>
          <p>Já tem conta? <Link to={`/login?next=${encodeURIComponent(`/produto/${slug}#avaliacoes`)}`} className="text-link underline">Entrar</Link></p>
        </div>
      )}
      </dialog>
      <dialog ref={photoDialog} className="product-photo-dialog" aria-label="Foto da avaliação">
        <button type="button" className="product-zoom" aria-label="Fechar foto da avaliação" onClick={() => photoDialog.current?.close()}><X size={22} aria-hidden /></button>
        {currentPhoto && <img src={currentPhoto.url} alt={`Foto de avaliação com nota ${currentPhoto.rating} de 5`} />}
        {media.length > 1 && (
          <div className="flex items-center justify-center gap-4 p-2 text-sm">
            <button type="button" className="review-gallery-arrow" aria-label="Foto anterior" disabled={photoIndex === 0} onClick={() => setPhotoIndex(index => index - 1)}><ChevronLeft size={20} /></button>
            <span>{photoIndex + 1} / {media.length}</span>
            <button type="button" className="review-gallery-arrow" aria-label="Próxima foto" disabled={photoIndex >= media.length - 1} onClick={() => setPhotoIndex(index => index + 1)}><ChevronRight size={20} /></button>
          </div>
        )}
      </dialog>
    </section>
  );
}
