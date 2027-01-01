import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { ApiError, apiGet, apiSend } from '../../services/api';
import type { DataResponse, ProductReviews as ReviewsPayload } from '../../types/catalog';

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

function useReviews(slug: string) {
  return useQuery({
    queryKey: ['reviews', slug],
    enabled: Boolean(slug),
    queryFn: () => apiGet<DataResponse<ReviewsPayload>>(`/api/products/${slug}/reviews`),
  });
}

export function ProductReviewSummary({ slug, cardSummary }: { slug: string; cardSummary?: ReviewsPayload['summary'] }) {
  const reviews = useReviews(slug);
  const summary = reviews.data?.data.summary ?? cardSummary;
  if (summary && cardSummary) {
    return (
      <span className="mt-3 inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink-500">
        <StarRow value={summary.average ?? 0} size={14} label={summary.average == null ? 'Sem nota' : 'Nota ' + summary.average.toLocaleString('pt-BR') + ' de 5'} />
        <span>({summary.count.toLocaleString('pt-BR')} {summary.count === 1 ? 'avaliação' : 'avaliações'})</span>
      </span>
    );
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

export function ProductReviews({ slug }: { slug: string }) {
  const { user } = useShop();
  const queryClient = useQueryClient();
  const reviews = useReviews(slug);
  const payload = reviews.data?.data;
  const [filter, setFilter] = useState('all');
  const [order, setOrder] = useState('recent');
  const [visible, setVisible] = useState(4);
  const entries = (payload?.reviews ?? []).filter(review => filter === 'all' || review.rating === Number(filter));
  if (order === 'high') entries.sort((a, b) => b.rating - a.rating);
  if (order === 'low') entries.sort((a, b) => a.rating - b.rating);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setRating(payload?.mine?.rating ?? 0);
    setComment(payload?.mine?.comment ?? '');
  }, [payload?.mine?.rating, payload?.mine?.comment]);

  function refreshRatings() {
    return Promise.all([['reviews', slug], ['home'], ['products'], ['category'], ['product', slug]].map(
      queryKey => queryClient.invalidateQueries({ queryKey }),
    ));
  }

  const save = useMutation({
    mutationFn: () => apiSend(`/api/products/${slug}/reviews`, 'POST', { rating, comment: comment.trim() }),
    onSuccess: async () => {
      setError('');
      await refreshRatings();
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível publicar a avaliação.');
    },
  });

  const remove = useMutation({
    mutationFn: (reviewId: string) => apiSend(`/api/products/${slug}/reviews/${reviewId}`, 'DELETE'),
    onSuccess: async () => {
      setRating(0);
      setComment('');
      await refreshRatings();
    },
  });

  function publish() {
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
    <section id="avaliacoes" className="product-reviews mt-10 rounded-3xl border border-blush-200 bg-white p-4 sm:p-7" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="type-section">Avaliações</h2>
      <div className="mt-5 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
      <div className="min-w-0 rounded-2xl bg-blush-50 p-4 sm:p-5">
        <h3 className="font-semibold">Nota dos clientes</h3>
        <ProductReviewSummary slug={slug} />
        {payload?.summary.count ? (
          <p className="mt-2 text-sm text-ink-500">Média de todas as avaliações publicadas.</p>
        ) : null}

      {user?.role === 'CLIENT' ? (
        <form
          className="mt-5 border-t border-blush-200 pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            publish();
          }}
        >
          <p className="text-sm font-semibold text-ink-900">{payload?.mine ? 'Sua avaliação' : 'Avaliar este produto'}</p>
          <div className="mt-3">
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
          {error ? <p role="alert" className="mt-2 text-sm text-magenta-700">{error}</p> : null}
          <button type="submit" className="btn-cart mt-4 max-w-xs" disabled={save.isPending}>
            {payload?.mine ? 'Atualizar avaliação' : 'Publicar avaliação'}
          </button>
        </form>
      ) : !user ? (
        <p className="mt-6 text-sm text-ink-700">
          <Link to={`/login?next=${encodeURIComponent(`/produto/${slug}`)}`} className="text-link font-semibold">
            Entre na sua conta
          </Link>{' '}
          para comentar e avaliar este produto.
        </p>
      ) : null}

      </div>
      <div className="min-w-0">
        <h3 className="font-semibold">Opiniões sobre o produto</h3>
        {reviews.isPending && <p className="mt-3 text-sm">Carregando avaliações…</p>}
        {reviews.isError && <button type="button" className="page-button mt-3" onClick={() => void reviews.refetch()}>Tentar carregar novamente</button>}
        {Boolean(payload?.reviews.length) && (
          <>
            {payload && payload.summary.count > payload.reviews.length && (
              <p className="mt-2 text-sm text-ink-500">Mostrando as {payload.reviews.length} avaliações mais recentes antes dos filtros.</p>
            )}
            <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <label className="text-sm">Filtrar por nota
                <select className="field mt-1" value={filter} onChange={event => { setFilter(event.target.value); setVisible(4); }}>
                  <option value="all">Todas as notas</option>
                  {[5, 4, 3, 2, 1].map(star => <option key={star} value={star}>{star} {star === 1 ? 'estrela' : 'estrelas'}</option>)}
                </select>
              </label>
              <label className="text-sm">Ordenar por
                <select className="field mt-1" value={order} onChange={event => { setOrder(event.target.value); setVisible(4); }}>
                  <option value="recent">Mais recentes</option>
                  <option value="high">Maior nota</option>
                  <option value="low">Menor nota</option>
                </select>
              </label>
            </div>
          </>
        )}
        <ul className="mt-4 space-y-3">
        {entries.slice(0, visible).map((review) => (
          <li key={review.id} className="rounded-[28px] border border-blush-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink-900">{review.authorName}</p>
                <p className="text-xs text-ink-500">{dateFormat.format(new Date(review.createdAt))}</p>
              </div>
              <StarRow value={review.rating} label={`${review.rating} de 5 estrelas`} />
            </div>
            <p className="mt-3 break-words whitespace-pre-line text-sm leading-6 text-ink-700">{review.comment}</p>
            {review.mine || user?.role === 'ADMIN' ? (
              <button
                type="button"
                className="mt-3 text-xs font-semibold tracking-[0.08em] text-magenta-700 uppercase"
                onClick={() => remove.mutate(review.id)}
              >
                Excluir
              </button>
            ) : null}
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
    </section>
  );
}
