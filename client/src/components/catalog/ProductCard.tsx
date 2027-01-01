import { useQueryClient } from '@tanstack/react-query';
import { productDetailQuery } from './productDetailQuery';
import { StarRow } from './ProductReviews';
import { Check, Heart, ShoppingBag } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandArt } from '../visuals/BrandArt';
import { useShop } from '../../context/ShopContext';
import type { ProductCard as ProductCardData } from '../../types/catalog';
import { formatBRL } from '../../utils/money';

export function ProductCard({ product }: { product: ProductCardData }) {
  const queryClient = useQueryClient();
  const { addToCart, isFavorite, toggleFavorite } = useShop();
  const [notice, setNotice] = useState('');
  const feedbackTimer = useRef<number>(undefined);
  const [confirmation, setConfirmation] = useState(0);
  const { average, count } = product.reviewSummary ?? { average: null, count: 0 };
  const onSale = product.salePriceCents != null && product.salePriceCents < product.priceCents;
  const discount = onSale ? Math.floor((product.priceCents - product.effectivePriceCents) * 100 / product.priceCents) : 0;
  const category = product.categories.find((item) => item.isPrimary) ?? product.categories[0];

  const prefetch = () => void queryClient.prefetchQuery(productDetailQuery(product.slug));
  const productLink = {
    to: `/produto/${product.slug}`,
    state: { product },
    onPointerEnter: prefetch,
    onPointerDown: prefetch,
    onFocus: prefetch,
  };

  function add() {
    if (!product.inStock) return;
    if (!addToCart(product)) return;
    setNotice('Adicionado');
    setConfirmation(count => count + 1);
    window.clearTimeout(feedbackTimer.current);
    feedbackTimer.current = window.setTimeout(() => setNotice(''), 1600);
  }

  return (
    <article data-reveal className="product-card group flex h-full flex-col rounded-2xl border border-blush-100 bg-white p-2 sm:p-3">
      <div className="relative">
        <button
          type="button"
          aria-pressed={isFavorite(product.id)}
          aria-label={isFavorite(product.id) ? `Remover ${product.name} dos favoritos` : `Favoritar ${product.name}`}
          onClick={() => toggleFavorite(product.id)}
          className="favorite-button absolute top-1 right-1 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/95 text-magenta-600 shadow-sm transition hover:scale-110 hover:bg-white"
        >
          <Heart size={17} fill={isFavorite(product.id) ? 'currentColor' : 'none'} />
        </button>
        {onSale ? <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-magenta-500 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">{discount > 0 ? discount + '% OFF' : 'Oferta'}</span> : null}
        {!onSale && product.isNewArrival ? <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-ink-700 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">Novo</span> : null}
        <Link {...productLink} className="product-photo block overflow-hidden rounded-2xl bg-blush-50/50">
          <div className="aspect-square p-2">
            <BrandArt slug={category?.slug} label={product.name} imageUrl={product.coverImageUrl} alt={product.name} fit="contain" />
          </div>
        </Link>
      </div>
      <p className="mt-3 truncate text-[11px] font-semibold tracking-[0.07em] text-ink-500 uppercase">{category?.name || 'Yo Beauty'}</p>
      <h3 className="mt-1 line-clamp-2 min-h-10 font-sans text-sm leading-5 font-semibold text-ink-900 sm:text-base sm:leading-5">
        <Link {...productLink} className="transition group-hover:text-magenta-600">{product.name}</Link>
      </h3>
      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-ink-500">
        <StarRow value={average ?? 0} size={14} label={average == null ? 'Sem nota' : 'Nota ' + average.toLocaleString('pt-BR') + ' de 5'} />
        <span>({count.toLocaleString('pt-BR')} {count === 1 ? 'avaliação' : 'avaliações'})</span>
      </div>
      <p className="mt-2 min-h-4 text-xs text-ink-500 line-through">{onSale ? formatBRL(product.priceCents) : ''}</p>
      <p className="mb-1 text-lg font-bold tracking-tight text-price sm:text-xl">{formatBRL(product.effectivePriceCents)}</p>
      {onSale && discount > 0 ? (
        <p className="mb-3 text-xs font-medium text-ink-700">Você economiza {formatBRL(product.priceCents - product.effectivePriceCents)}</p>
      ) : (
        <p className="mb-3 text-xs text-ink-500">{product.inStock ? 'Disponível para compra' : 'Indisponível no momento'}</p>
      )}
      {product.inStock && product.variants?.length ? (
        <Link {...productLink} className="product-add btn-cart mt-auto text-center">Escolher opções</Link>
      ) : <button
        type="button"
        className="product-add cart-feedback-button mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-magenta-700 px-2 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
        aria-label={(notice || (product.inStock ? "Adicionar ao carrinho" : "Sem estoque")) + ": " + product.name}
        onClick={add}
        disabled={!product.inStock}
        aria-live="polite"
      >
        {notice && <span key={confirmation} className="cart-feedback-ring" aria-hidden />}
        {product.inStock ? notice ? <Check key={confirmation} className="cart-confirmation" size={14} aria-hidden /> : <ShoppingBag size={16} aria-hidden /> : null}
        {notice || (product.inStock ? 'Adicionar ao carrinho' : 'Sem estoque')}
      </button>}
    </article>
  );
}
