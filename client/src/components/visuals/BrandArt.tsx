import { useState } from 'react';

type ArtProps = {
  slug?: string;
  label: string;
  imageUrl?: string | null;
  alt?: string;
  className?: string;
  fit?: 'cover' | 'contain';
  priority?: boolean;
};

export function BrandArt({ label, imageUrl, alt, className = '', fit = 'cover', priority = false }: ArtProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (imageUrl && failedUrl !== imageUrl) {
    return <img src={imageUrl} alt={alt ?? label} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" onError={() => setFailedUrl(imageUrl)} className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`} />;
  }

  return (
    <span role="img" aria-label={label + ' sem foto'} className={'no-photo ' + className}>
      <span aria-hidden>Yo</span>
    </span>
  );
}

export function HeroShowcase() {
  return (
    <div className="relative ml-auto h-[340px] w-full max-w-md" aria-hidden="true">
      <div className="absolute top-6 right-2 h-64 w-48 rounded-[2.2rem] bg-white/10 shadow-[0_20px_50px_rgba(80,0,40,0.25)]">
        <span className="absolute -top-3 left-8 h-8 w-14 rounded-t-full border-4 border-gold-300 border-b-0" />
        <span className="absolute -top-3 right-8 h-8 w-14 rounded-t-full border-4 border-gold-300 border-b-0" />
        <span className="absolute top-16 left-1/2 h-20 w-20 -translate-x-1/2 rounded-full border-4 border-gold-300" />
        <span className="absolute top-24 left-1/2 -translate-x-1/2 font-sans text-3xl text-gold-300">Yo</span>
      </div>
      <span className="absolute bottom-8 left-6 h-28 w-10 rounded-full bg-white/85" />
      <span className="absolute bottom-6 left-20 h-36 w-12 rounded-full bg-[#ff5b97]" />
      <span className="absolute right-0 bottom-4 h-16 w-16 rounded-full bg-[#ffd0e2]" />
    </div>
  );
}
