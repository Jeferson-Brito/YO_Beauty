import { useId } from 'react';

const logoUrl = '/brand/logo-carregamento.png';
const ring = 'M474.5 10.5a464 468 0 1 1 0 936a464 468 0 1 1 0-936';
const flourish = 'M109 521C82 471 167 393 264 408C389 410 509 506 609 523C687 540 751 515 817 478C858 455 907 419 893 400C879 378 854 403 838 422C834 396 822 377 806 387C780 402 805 453 817 475';

export function BrandLoadingMark() {
  const id = useId();
  const revealId = id + '-reveal';
  const shineId = id + '-shine';
  const gradientId = id + '-gradient';

  return (
    <svg className="brand-loader-mark" viewBox="0 0 949 957" aria-hidden="true">
      <defs>
        <mask id={revealId} maskUnits="userSpaceOnUse" x="0" y="0" width="949" height="957">
          <path className="brand-loader-ring-reveal" pathLength="1"
            d={ring} />
          <rect className="brand-loader-piece brand-loader-crown-reveal" x="345" y="59" width="260" height="162" />
          <rect className="brand-loader-piece brand-loader-initials-reveal" x="96" y="244" width="808" height="372" />

          <path d={flourish} fill="none" stroke="black" strokeWidth="28" strokeLinecap="round" />
          <path className="brand-loader-flourish-reveal" d={flourish} pathLength="1" />
          <rect className="brand-loader-piece brand-loader-name-reveal" x="183" y="592" width="602" height="187" />
          <rect className="brand-loader-piece brand-loader-signature-reveal" x="195" y="759" width="555" height="100" />
          <rect className="brand-loader-piece brand-loader-complete" width="949" height="957" />
        </mask>
        <linearGradient id={gradientId}>
          <stop offset="0" stopColor="black" />
          <stop offset=".45" stopColor="white" />
          <stop offset=".55" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <mask id={shineId} maskUnits="userSpaceOnUse" x="0" y="0" width="949" height="957">
          <rect className="brand-loader-shine-band" x="-395" y="-160" width="160" height="1350"
            fill={`url(#${gradientId})`} />
        </mask>
      </defs>
      <image href={logoUrl} width="949" height="957" mask={`url(#${revealId})`} />
      <g mask={`url(#${revealId})`}>
        <image className="brand-loader-shine" href={logoUrl} width="949" height="957" mask={`url(#${shineId})`} />
      </g>
      <path className="brand-loader-ring-light" d={ring} pathLength="1" />
      <g fill="#fff4cc">
        <path className="brand-loader-star brand-loader-star-crown" d="m475 60 3 14 14 3-14 3-3 14-3-14-14-3 14-3z" />
        <path className="brand-loader-star brand-loader-star-heart" d="m889 385 3 11 11 3-11 3-3 11-3-11-11-3 11-3z" />
        <path className="brand-loader-star brand-loader-star-rim" d="m179 835 2 8 8 2-8 2-2 8-2-8-8-2 8-2z" />
      </g>
    </svg>
  );
}
