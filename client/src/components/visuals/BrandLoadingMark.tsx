export function BrandLoadingMark() {
  return (
    <div className="brand-loader" role="status" aria-label="Carregando Yo Beauty">
      <svg className="brand-loader-mark" viewBox="0 0 1000 1000" aria-hidden="true">
        <defs>
          <linearGradient id="brand-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f0d38b" />
            <stop offset=".22" stopColor="#b47d2d" />
            <stop offset=".48" stopColor="#edcc78" />
            <stop offset=".7" stopColor="#9c6924" />
            <stop offset="1" stopColor="#e8c26d" />
          </linearGradient>
          <linearGradient id="brand-gold-light" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6dfa1" />
            <stop offset=".5" stopColor="#bb883c" />
            <stop offset="1" stopColor="#e6c477" />
          </linearGradient>
        </defs>

        <circle className="brand-loader-ring-shadow" pathLength="1" cx="500" cy="500" r="474" />
        <circle className="brand-loader-ring" pathLength="1" cx="500" cy="500" r="464" />
        <circle className="brand-loader-ring-inner" pathLength="1" cx="500" cy="500" r="455" />
        <circle className="brand-loader-ring-glint" pathLength="1" cx="500" cy="464" r="464" />

        <path className="brand-loader-sparkle sparkle-one" d="m250 325 9 22 22 9-22 9-9 22-9-22-22-9 22-9Z" />
        <path className="brand-loader-sparkle sparkle-two" d="m752 402 7 18 18 7-18 7-7 18-7-18-18-7 18-7Z" />
        <path className="brand-loader-sparkle sparkle-three" d="m710 665 6 14 14 6-14 6-6 14-6-14-14-6 14-6Z" />
        <circle className="brand-loader-dust dust-one" cx="278" cy="620" r="5" />
        <circle className="brand-loader-dust dust-two" cx="735" cy="330" r="4" />
        <path className="brand-loader-crown-shadow" d="M390 224 365 131 445 188 500 83 557 188 637 131 611 224Z" />
        <path className="brand-loader-crown" pathLength="1" d="M390 219 365 131 445 188 500 83 557 188 637 131 611 219Z" />
        <circle className="brand-loader-crown-jewel" cx="365" cy="130" r="12" />
        <circle className="brand-loader-crown-jewel" cx="500" cy="80" r="14" />
        <circle className="brand-loader-crown-jewel" cx="637" cy="130" r="12" />
        <path className="brand-loader-crown-base" pathLength="1" d="M389 226h223" />

        <text className="brand-loader-y" x="458" y="604" textAnchor="middle">Y</text>
        <text className="brand-loader-o" x="572" y="604" textAnchor="middle">O</text>
        <path className="brand-loader-swash-shadow" pathLength="1" d="M108 548c56-97 158-107 259-70 121 45 225 131 339 116 65-9 116-58 171-105 16-14 31-28 44-44-18 13-33 17-45 6-10-10-5-26 6-34 14-11 33-3 35 11 4 22-21 44-42 62-60 53-119 109-194 121-133 22-246-75-375-122-84-30-157-12-207 42-22 24-39 50-51 78" />
        <path className="brand-loader-swash" pathLength="1" d="M108 548c56-97 158-107 259-70 121 45 225 131 339 116 65-9 116-58 171-105 16-14 31-28 44-44-18 13-33 17-45 6-10-10-5-26 6-34 14-11 33-3 35 11 4 22-21 44-42 62-60 53-119 109-194 121-133 22-246-75-375-122-84-30-157-12-207 42-22 24-39 50-51 78" />

        <text className="brand-loader-beauty" x="500" y="773" textAnchor="middle">Beauty</text>
        <path className="brand-loader-rule" pathLength="1" d="M220 824h231m98 0h231" />
        <path className="brand-loader-heart" pathLength="1" d="M500 855c-15-20-43-3 0 28 43-31 15-48 0-28Z" />
        <text className="brand-loader-tagline" x="500" y="910" textAnchor="middle">Make, Cosméticos &amp; Acessórios</text>
      </svg>
    </div>
  );
}
