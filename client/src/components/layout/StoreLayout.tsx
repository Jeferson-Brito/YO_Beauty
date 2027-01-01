import { useIsFetching, useQuery } from '@tanstack/react-query';
import { Banknote, ChevronRight, Package, Sparkles, Tag, House, LayoutGrid, ChevronDown, CreditCard, Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandArt } from '../visuals/BrandArt';
import { useHome, useShop } from '../../context/ShopContext';
import { configureAnalytics, denyConsent, grantConsent, readConsent, track } from '../../services/analytics';
import { apiGet } from '../../services/api';
import type { ListResponse, ProductCard, StoreSettings } from '../../types/catalog';
import { formatBRL, whatsappHref } from '../../utils/money';
import { enabledPaymentMethods } from '../../utils/order-whatsapp';
import { useScrollReveal } from '../visuals/useScrollReveal';
import { BrandLoadingMark } from '../visuals/BrandLoadingMark';
export function StoreLayout() {
  const home = useHome();
  const location = useLocation();
  const [loaderElapsed, setLoaderElapsed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLoaderElapsed(true), 3000);
    return () => window.clearTimeout(timer);
  }, []);
  const [imagesReady, setImagesReady] = useState(false);
  const storefrontRef = useRef<HTMLDivElement>(null);
  const initialRequests = useIsFetching({ predicate: query => query.state.data === undefined });
  const showLoader = !home.isError && (!loaderElapsed || !imagesReady);

  useEffect(() => {
    if (imagesReady) return;
    const timeout = window.setTimeout(() => setImagesReady(true), 9000);
    return () => window.clearTimeout(timeout);
  }, [imagesReady]);

  useEffect(() => {
    if (imagesReady || home.isLoading || initialRequests) return;
    const storefront = storefrontRef.current;
    if (!storefront) return;
    let cancelled = false;
    const frame = requestAnimationFrame(async () => {
      const images = Array.from(storefront.querySelectorAll('img')).filter(image => {
        const bounds = image.getBoundingClientRect();
        return bounds.width > 0 && bounds.bottom > 0 && bounds.top < window.innerHeight;
      });
      await Promise.allSettled(images.map(image => {
        image.loading = 'eager';
        return image.decode();
      }));
      if (!cancelled) setImagesReady(true);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [home.isLoading, imagesReady, initialRequests, location.pathname]);

  const contentRef = useRef<HTMLDivElement>(null);
  useScrollReveal(contentRef, `${location.pathname}:${home.isLoading}`);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [location.pathname, location.search]);
  const [reviewingConsent, setReviewingConsent] = useState(false);
  const [consentVersion, setConsentVersion] = useState(0);
  const loadedStore = home.data?.data.store;
  useEffect(() => {
    document.documentElement.dataset.theme = loadedStore?.theme ?? 'rosa';
    return () => { delete document.documentElement.dataset.theme; };
  }, [loadedStore?.theme]);
  useEffect(() => {
    if (!loadedStore) return;
    configureAnalytics(loadedStore);
    track('page_view', { path: location.pathname });
  }, [location.pathname, loadedStore]);

  if (home.isError) {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div><p>Não foi possível carregar a loja agora.</p><button type="button" className="page-button mt-4" onClick={() => void home.refetch()}>Tentar novamente</button></div>
      </div>
    );
  }

  const storefront = home.data?.data;
  const store = storefront?.store;
  return (
    <>
    {store && storefront && <div ref={storefrontRef} inert={showLoader} className="storefront flex min-h-screen flex-col bg-blush-50">
      <div className="sticky top-0 z-30 shadow-sm" style={{ overflowAnchor: 'none' }}>
        <SiteHeader categories={storefront.menuCategories} />
      </div>
      <div ref={contentRef} key={location.pathname} className="page-enter flex-1">
        <Outlet />
      </div>
      <SiteFooter store={store} onReviewConsent={() => setReviewingConsent(true)} />
      {store.analyticsEnabled && (reviewingConsent || (consentVersion >= 0 && readConsent() === null)) ? (
        <ConsentBanner
          onAllow={() => {
            grantConsent();
            setReviewingConsent(false);
            setConsentVersion((value) => value + 1);
          }}
          onDeny={() => {
            denyConsent();
            setReviewingConsent(false);
            setConsentVersion((value) => value + 1);
          }}
        />
      ) : null}
    </div>}
    {showLoader && (
      <div className="brand-loader-screen storefront-loader grid place-items-center overflow-hidden" role="status" aria-label="Carregando a loja">
        <BrandLoadingMark />
      </div>
    )}
    </>
  );
}

function SiteHeader({ categories }: { categories: { name: string; slug: string }[] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { cartCount, cart, favorites, user } = useShop();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDialogElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const logoLink = useRef<HTMLAnchorElement>(null);
  const headerActions = useRef<HTMLDivElement>(null);
  const previousPositions = useRef<DOMRect[]>([]);
  const movement = useRef<Animation[]>([]);
  const compact = scrolled;
  const categoryLinks = categories.filter((category) => category.slug !== 'lancamentos' && category.slug !== 'promocoes');
  const onCategoryPage = location.pathname.startsWith('/categoria/') || location.pathname === '/produtos';
  const showStoreShortcuts = ['/', '/produtos', '/lancamentos', '/ofertas'].includes(location.pathname);
  const query = term.trim();
  const suggestions = useQuery({
    queryKey: ['search-suggest', debounced],
    enabled: suggestOpen && debounced.length > 0,
    queryFn: () => apiGet<ListResponse<ProductCard>>(`/api/products?pageSize=8&sort=name&q=${encodeURIComponent(debounced)}`),
  });

  useEffect(() => {
    let compactNow = false;
    const onScroll = () => {
      const y = window.scrollY;
      const next = compactNow ? y > 48 : y > 160;
      if (next === compactNow) return;
      compactNow = next;
      previousPositions.current = [logoLink.current, headerActions.current]
        .map(element => element!.getBoundingClientRect());
      setScrolled(next);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const positions = previousPositions.current;
    previousPositions.current = [];
    movement.current.forEach(animation => animation.cancel());
    if (!positions.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    movement.current = [logoLink.current, headerActions.current].flatMap((element, index) => {
      if (!element) return [];
      const current = element.getBoundingClientRect();
      const deltaX = positions[index].left - current.left;
      const deltaY = positions[index].top - current.top;
      return element.animate(
        [{ transform: 'translate(' + deltaX + 'px, ' + deltaY + 'px)' }, { transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(.2,.75,.25,1)' },
      );
    });
  }, [compact]);

  useEffect(() => {
    if (searchExpanded) formRef.current?.querySelector('input')?.focus();
  }, [searchExpanded]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = menuRef.current;
    dialog?.showModal();
    return () => {
      document.body.style.overflow = previous;
      dialog?.close();
      headerRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Abrir menu"]')?.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    const node = headerRef.current;
    if (!node) return;
    const apply = () => document.documentElement.style.setProperty('--store-header-offset', `${node.offsetHeight + 16}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setTerm(new URLSearchParams(location.search).get('q') ?? '');
    setSuggestOpen(false);
    setOpen(false);
    setSearchExpanded(false);
    setCategoryMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (!formRef.current?.contains(event.target as Node)) setSuggestOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

  function search(event: FormEvent) {
    event.preventDefault();
    setSuggestOpen(false);
    setOpen(false);
    navigate(query ? `/produtos?q=${encodeURIComponent(query)}` : '/produtos');
  }

  function closeSuggestions() {
    setSuggestOpen(false);
    setOpen(false);
  }

  const current = query === debounced ? suggestions.data : undefined;
  const results = current?.data ?? [];
  const total = current?.meta?.total ?? results.length;
  const waiting = query.length > 0 && (query !== debounced || suggestions.isFetching);

  return (
    <header ref={headerRef} className={`store-header ${compact ? 'is-compact' : ''}`}>
      <div className={`header-main store-wrap grid grid-cols-[auto_1fr_auto] items-center lg:grid-cols-[1fr_auto_1fr] gap-3`}>
        <button type="button" className={`grid h-11 w-11 place-items-center text-ink-700 transition hover:text-magenta-600 ${compact ? '' : 'lg:hidden'}`} aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu />
        </button>
        <form inert={compact && !searchExpanded} id="header-search" ref={formRef} onSubmit={search} className={`header-search relative col-span-3 lg:col-span-1 lg:col-start-1 ${suggestOpen ? 'z-20' : ''} ${searchExpanded ? 'search-expanded' : ''}`}>
          <label className="relative block">
            <span className="sr-only">Buscar produtos</span>
            <button type="submit" className="absolute top-1/2 left-0 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-ink-500 transition hover:text-magenta-600" aria-label="Pesquisar">
              <Search size={16} />
            </button>
            <input
              value={term}
              role="combobox"
              aria-expanded={suggestOpen && query.length > 0}
              aria-controls="search-suggestions"
              aria-autocomplete="list"
              onChange={(event) => {
                const value = event.target.value;
                setTerm(value);
                setSuggestOpen(value.trim().length > 0);
              }}
              onFocus={() => {
                if (query.length > 0) setSuggestOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') { setSuggestOpen(false); setSearchExpanded(false); }
              }}
              placeholder="O que você está procurando hoje?"
              className={`w-full rounded-full border border-blush-200 bg-blush-50 pr-4 pl-11 text-base focus:bg-white placeholder:text-ink-500 focus:border-magenta-400 lg:max-w-xs ${compact ? 'py-2' : 'py-2.5'}`}
            />
          </label>
          {!term && !compact && <div className="search-shortcuts">
            <Link to="/ofertas">Promoções</Link>
            <Link to="/lancamentos">Novidades</Link>
          </div>}
          {suggestOpen && query.length > 0 ? (
            <div id="search-suggestions" className="absolute top-full left-0 z-40 mt-2 w-[min(420px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-blush-200 bg-white shadow-lg">
              {waiting && results.length === 0 ? <p className="px-4 py-3 text-sm text-ink-500">Buscando...</p> : null}
              {!waiting && results.length === 0 ? <p className="px-4 py-3 text-sm text-ink-500">Nenhum produto encontrado.</p> : null}
              <ul>
                {results.map((product) => {
                  const category = product.categories.find((item) => item.isPrimary) ?? product.categories[0];
                  return (
                    <li key={product.id}>
                      <Link
                        to={`/produto/${product.slug}`}
                        state={{ product }}
                        className="flex items-center gap-3 px-3 py-2 text-sm text-ink-900 transition hover:bg-blush-50"
                        onClick={closeSuggestions}
                      >
                        <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-blush-50">
                          <BrandArt slug={category?.slug} label={product.name} imageUrl={product.coverImageUrl} alt="" fit="contain" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{product.name}</span>
                        <span className="shrink-0 text-xs font-semibold text-magenta-700">{formatBRL(product.effectivePriceCents)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <button type="submit" className="w-full border-t border-blush-200 px-4 py-3 text-left text-sm font-semibold text-magenta-700 transition hover:bg-blush-50">
                Pesquisar “{query}”{total > results.length ? ` · ${total} produtos` : ''}
              </button>
            </div>
          ) : null}
        </form>
        <Link ref={logoLink} to="/" className="col-start-2 row-start-1 justify-self-center transition duration-200 hover:opacity-75 lg:col-start-2">
          <img
            src="/brand/logo-horizontal.png"
            alt="Yo Beauty"
            className="header-logo h-auto w-[120px] object-contain sm:w-[144px] lg:w-[160px]"
          />
        </Link>
        <div ref={headerActions} className={`col-start-3 row-start-1 flex items-center justify-end text-ink-700 ${compact ? 'gap-4' : 'gap-5'}`}>
          {compact ? <button type="button" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/60" aria-label="Abrir busca" aria-expanded={searchExpanded} aria-controls="header-search" onClick={() => setSearchExpanded(value => !value)}><Search size={20} /></button> : null}
          <Link to={user ? '/minha-conta' : '/login'} aria-label="Minha conta" className="hidden text-center transition hover:text-magenta-600 sm:block">
            <UserRound className="mx-auto" size={22} />
            <span className={compact ? 'sr-only' : 'mt-1 block text-[11px] leading-tight'}>{user ? (user.name.includes('@') ? 'Conta' : user.name.trim().split(/\s+/)[0] || 'Conta') : 'Entrar'}</span>
            <span className={compact ? 'sr-only' : 'block text-[11px] leading-tight text-ink-500'}>Minha conta</span>
          </Link>
          <Link to="/favoritos" aria-label="Favoritos" className="hidden text-center transition hover:text-magenta-600 sm:block">
            <Heart className="mx-auto" size={22} />
            <span className={compact ? 'sr-only' : 'mt-1 block text-[11px]'}>Favoritos ({favorites.length})</span>
          </Link>
          <Link to="/carrinho" aria-label={`Meu carrinho, ${cartCount} ${cartCount === 1 ? 'item' : 'itens'}`} className="header-cart relative grid min-h-11 min-w-11 content-center text-center transition hover:text-magenta-600">
            <ShoppingBag className="mx-auto" size={22} />
            <span className="absolute top-0 right-0 grid h-5 min-w-5 translate-x-1/3 place-items-center rounded-full bg-magenta-500 px-1 text-[10px] font-semibold text-white">
              {cartCount}
            </span>
            <span className={compact ? 'sr-only' : 'mt-1 hidden text-[11px] sm:block'}>Carrinho · {formatBRL(cart.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0))}</span>
          </Link>
        </div>
      </div>
      <nav inert={compact} hidden={!showStoreShortcuts} aria-label="Atalhos da loja" className="header-shortcuts flex items-center justify-evenly border-t border-blush-100 text-sm font-semibold lg:hidden">
          <NavLink to="/produtos" className="py-3 aria-[current=page]:text-magenta-700">Produtos</NavLink>
          <NavLink to="/lancamentos" className="py-3 aria-[current=page]:text-magenta-700">Lançamentos</NavLink>
          <NavLink to="/ofertas" className="py-3">Ofertas</NavLink>
        </nav>
      <nav inert={compact} className={`header-categories store-wrap hidden items-start justify-center lg:flex ${compact ? 'gap-x-6 gap-y-2 pb-2' : 'gap-x-6 gap-y-3 pb-4'}`} aria-label="Navegação principal">
        <div
          className={`category-menu relative flex ${categoryMenuOpen ? 'is-open' : ''}`}
          onMouseEnter={() => setCategoryMenuOpen(true)}
          onMouseLeave={() => setCategoryMenuOpen(false)}
          onFocus={() => setCategoryMenuOpen(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setCategoryMenuOpen(false); }}
          onKeyDown={(event) => { if (event.key === 'Escape') { setCategoryMenuOpen(false); (event.currentTarget.querySelector('button') as HTMLButtonElement | null)?.focus(); } }}
        >
          <button type="button" className="nav-link inline-flex h-5 items-center gap-1 leading-none" aria-haspopup="true" aria-expanded={categoryMenuOpen} aria-current={onCategoryPage ? 'page' : undefined} onClick={() => setCategoryMenuOpen((value) => !value)}>
            <span className="underline-offset-[6px]">Categorias</span>
            <ChevronDown size={14} strokeWidth={2.25} aria-hidden className="transition-transform duration-200" />
          </button>
          <div className="category-dropdown pointer-events-none invisible absolute top-full left-1/2 z-40 w-56 -translate-x-1/2 pt-3">
            <ul className="overflow-hidden rounded-2xl bg-white py-1 shadow-lg ring-1 ring-blush-100">
              <li><NavLink to="/produtos" className="block px-4 py-2.5 text-sm font-semibold hover:bg-blush-50" onClick={() => setCategoryMenuOpen(false)}>Todos os produtos</NavLink></li>
              {categoryLinks.map((category) => (
                <li key={category.slug}>
                  <NavLink
                    to={`/categoria/${category.slug}`}
                    className="block px-4 py-2.5 text-sm tracking-wide text-ink-900 transition hover:bg-blush-50 hover:text-magenta-600"
                    onClick={() => setCategoryMenuOpen(false)}
                  >
                    {category.name}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <NavLink to="/lancamentos" className="nav-link inline-flex h-5 items-center gap-2">Novidades <Sparkles size={14} className="text-gold-700" aria-hidden /></NavLink>
        <NavLink to="/ofertas" className="nav-link inline-flex h-5 items-center">Ofertas</NavLink>
        <ComingSoonNav label="Cupons" />
        <ComingSoonNav label="Moda" />
        <NavLink to="/pagina/contato" className="nav-link inline-flex h-5 items-center">Contato</NavLink>
      </nav>
      {open ? (
        <dialog
          ref={menuRef}
          aria-label="Menu da loja"
          className="store-mobile-menu menu-enter fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(370px,89vw)] max-w-none overflow-y-auto overscroll-contain bg-white text-ink-900 shadow-2xl backdrop:bg-ink-900/45 backdrop:backdrop-blur-sm"
          onCancel={() => setOpen(false)}
          onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
        >
          <div className="flex min-h-full flex-col">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-blush-100 bg-white px-5 py-3">
              <img src="/brand/logo-horizontal.png" alt="Yo Beauty" className="w-32" />
              <button type="button" className="grid size-11 place-items-center rounded-full bg-blush-50 text-ink-700 hover:bg-blush-100" aria-label="Fechar menu" onClick={() => setOpen(false)}>
                <X size={21} />
              </button>
            </div>
            <nav aria-label="Loja" className="px-5 py-4">
              <div className="mb-4 grid grid-cols-2 gap-2 text-sm font-semibold">
                <NavLink to="/lancamentos" className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-blush-50 text-ink-900 drawer-feature" onClick={() => setOpen(false)}>
                  <Sparkles size={17} /> Novidades
                </NavLink>
                <NavLink to="/ofertas" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blush-50 text-ink-900 drawer-feature" onClick={() => setOpen(false)}>
                  <Tag size={17} /> Ofertas
                </NavLink>
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <NavLink to="/pedidos" className="drawer-link" onClick={() => setOpen(false)}><Package /> Meus pedidos</NavLink>
                <NavLink to="/pagina/contato" className="drawer-link" onClick={() => setOpen(false)}>Contato</NavLink>
              </div>
              <NavLink to="/" end className="drawer-link" onClick={() => setOpen(false)}><House /> Início</NavLink>
              <NavLink to="/produtos" className="drawer-link" onClick={() => setOpen(false)}><LayoutGrid /> Todos os produtos</NavLink>
              <h2 className="mt-4 border-t border-blush-100 pt-4 pb-2 font-sans text-2xl font-semibold">Categorias</h2>
              {categoryLinks.map((category) => (
                <NavLink key={category.slug} to={'/categoria/' + category.slug} className="drawer-link justify-between" onClick={() => setOpen(false)}>
                  {category.name}<ChevronRight />
                </NavLink>
              ))}
              <div className="mt-3 grid gap-2 border-t border-blush-100 pt-3">
                <ComingSoonNav label="Cupons" />
                <ComingSoonNav label="Moda" />
              </div>
            </nav>
            <nav aria-label="Área do cliente" className="mt-auto bg-blush-50 px-5 py-4">
              <NavLink to="/favoritos" className="drawer-link" onClick={() => setOpen(false)}><Heart /> Favoritos</NavLink>
              <NavLink to={user ? '/minha-conta' : '/login'} className="drawer-link" onClick={() => setOpen(false)}>
                <UserRound /> {user ? 'Minha conta' : 'Entrar ou criar conta'}
              </NavLink>
            </nav>
          </div>
        </dialog>
      ) : null}
    </header>
  );
}

const paymentIcons = {
  cash: Banknote,
  pix: PixIcon,
  credit: CreditCard,
  debit: CreditCard,
};

function ComingSoonNav({ label }: { label: string }) {
  return (
    <span className="inline-flex min-h-5 items-center gap-1.5 whitespace-nowrap text-sm text-gray-500">
      {label} <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] leading-none text-gray-600">Em breve</span>
    </span>
  );
}

function SiteFooter({ store, onReviewConsent }: { store: StoreSettings; onReviewConsent: () => void }) {
  const footer = useRef<HTMLElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const footerScroll = useRef<number>(undefined);
  const payments = enabledPaymentMethods(store.paymentMethods);
  const whatsapp = whatsappHref(store.whatsappNumber, store.whatsappMessage);

  useEffect(() => {
    const element = footer.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      const disclosure = details.current;
      if (!entry.isIntersecting && disclosure?.open) {
        const focusWasInside = disclosure.contains(document.activeElement);
        disclosure.open = false;
        if (focusWasInside) disclosure.querySelector('summary')?.blur();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <footer ref={footer} className="store-footer mt-8">
      <details ref={details} className="footer-disclosure" onToggle={event => {
        window.clearTimeout(footerScroll.current);
        if (!event.currentTarget.open) return;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // Measure the end of the page after the panel has expanded.
        footerScroll.current = window.setTimeout(() => {
          if (!details.current?.open) return;
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: reducedMotion ? 'instant' : 'smooth',
          });
        }, reducedMotion ? 0 : 280);
      }}>
        <summary className="footer-toggle">
          <span className="footer-more">Mais informações</span>
          <span className="footer-less">Menos informações</span>
          <ChevronDown size={16} aria-hidden />
        </summary>
        <div className="footer-expanded">
          <div className="store-wrap footer-columns">
            <div>
              <img src="/brand/logo-horizontal-branco.png" alt="Yo Beauty" className="w-32" />
              {store.footerNote && <p className="mt-2 text-sm text-white/85">{store.footerNote}</p>}
              {store.socialLinks.instagram && (
                <a href={store.socialLinks.instagram} target="_blank" rel="noreferrer">Instagram</a>
              )}
            </div>
            <div>
              <h2 className="footer-heading">Atendimento</h2>
              <div className="flex flex-col items-start">
                {store.contactPhone && <a href={'tel:' + store.contactPhone.replace(/[^+0-9]/g, '')}>{store.contactPhone}</a>}
                {store.contactEmail && <a href={'mailto:' + store.contactEmail}>{store.contactEmail}</a>}
                {store.businessHours && <p className="mt-1 text-sm text-white/85">{store.businessHours}</p>}
              </div>
            </div>
            {payments.length > 0 && (
              <div>
                <h2 className="footer-heading">Formas de pagamento</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {payments.map(method => {
                    const Icon = paymentIcons[method.id];
                    return (
                      <li key={method.id} className="flex items-center gap-1.5 rounded-lg border border-white/25 px-2 py-1.5 text-xs">
                        <Icon size={15} aria-hidden />
                        {method.label}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </details>

      <div className="footer-essentials">
        <div className="store-wrap">
        <nav aria-label="Links do rodapé" className="footer-links">
          <Link to="/pagina/sobre">Sobre nós</Link>
          <Link to="/pagina/termos">Termos de uso</Link>
          <Link to="/pagina/privacidade">Privacidade</Link>
          <Link to="/pagina/contato">Contato</Link>
          {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>}
          {store.analyticsEnabled && <button type="button" onClick={onReviewConsent}>Preferências de visita</button>}
        </nav>
        <p className="text-xs text-ink-500">Site desenvolvido pela <a className="font-semibold text-magenta-700 underline underline-offset-2" href="https://brisoft.com.br">Brisoft</a>.</p>
        </div>
      </div>
    </footer>
  );
}

function ConsentBanner({ onAllow, onDeny }: { onAllow: () => void; onDeny: () => void }) {
  return (
    <div className="sticky bottom-0 z-40 border-t border-blush-200 bg-white px-3 py-2 shadow-lg sm:p-4">
      <div className="store-wrap flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-xs leading-4 text-ink-700 sm:text-sm">
          Podemos registrar visitas anônimas para entender o que é mais visto na loja.
        </p>
        <div className="flex gap-2">
          <button type="button" className="min-h-11 rounded-full border border-blush-200 px-3 text-xs sm:px-4 sm:text-sm" onClick={onDeny}>Agora não</button>
          <button type="button" className="min-h-11 rounded-full bg-magenta-600 px-3 text-xs text-white sm:px-4 sm:text-sm" onClick={onAllow}>Permitir visitas</button>
        </div>
      </div>
    </div>
  );
}

function PixIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 3.2 14.4 7.1 12 9.2 9.6 7.1 12 3.2Zm6.8 6.4 1.8 2.4-1.8 2.4-2.4-1.8 2.4-3Zm-13.6 0 2.4 1.8-2.4 1.8L3.8 12l1.4-2.4ZM12 14.8l2.4 1.9L12 20.8 9.6 16.7 12 14.8Z" />
    </svg>
  );
}
