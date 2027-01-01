import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StoreBanner } from '../../types/catalog';

export const sponsoredPlacements = {
  'ad-home-top': 'Vitrine · Após as categorias',
  'ad-home-middle': 'Vitrine · Entre as coleções',
  'ad-product-top': 'Produto · Topo no PC e compra no celular',
};

export function isSponsoredPlacement(position: string) {
  return Object.hasOwn(sponsoredPlacements, position);
}

export function SponsoredBanner({ banner, compact = false }: { banner?: StoreBanner; compact?: boolean }) {
  const href = banner?.buttonUrl?.trim();
  if (!banner || !href) return null;

  let destination: URL;
  try {
    destination = new URL(href, window.location.origin);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(destination.protocol)) return null;

  const external = destination.origin !== window.location.origin;
  const className = 'flex items-center gap-2 overflow-hidden rounded-xl border border-blush-200 bg-white p-1.5 pr-3 hover:border-magenta-400 ' + (compact ? 'min-h-11' : 'min-h-14');
  const content = (
    <>
      {banner.imageUrl && (
        <img src={banner.imageUrl} alt={banner.altText || ''} loading="lazy" decoding="async"
          className={compact ? 'h-8 w-12 shrink-0 rounded-md object-contain' : 'h-14 w-20 shrink-0 rounded-lg object-contain sm:h-20 sm:w-36'} />
      )}
      <div className="min-w-0 flex-1 break-words">
        <span className="block text-[10px] tracking-wide text-ink-500 uppercase">Patrocinado</span>
        <span className={compact ? 'line-clamp-2 text-xs leading-4 font-semibold text-ink-900 lg:line-clamp-1' : 'block text-sm font-semibold text-ink-900'}>{banner.title}</span>
        {!compact && banner.subtitle && <span className="block text-xs text-ink-700">{banner.subtitle}</span>}
      </div>
      {!compact && <span className="hidden text-sm text-magenta-700 sm:inline">{banner.buttonText || 'Saiba mais'}</span>}
      <ArrowUpRight className="shrink-0 text-magenta-700" size={17} aria-hidden />
    </>
  );

  return external
    ? <a className={className} href={destination.href} target="_blank" rel="sponsored noopener noreferrer">{content}</a>
    : <Link className={className} to={destination.pathname + destination.search + destination.hash}>{content}</Link>;
}
