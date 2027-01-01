import { AccountDetails } from './AccountDetails';
import { orderStatusLabel } from '../utils/order-status';
import { ArrowRight, ChevronRight, Eye, EyeOff, Heart, LogOut, Mail, Package, Search, ShieldCheck, ShoppingBag, Sparkles, UserRound } from 'lucide-react';
import { LineThumb } from '../components/catalog/LineThumb';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { useShop } from '../context/ShopContext';
import { ApiError, apiSend } from '../services/api';
import { track } from '../services/analytics';
import { useMyOrders } from './CheckoutPage';
import { formatBRL } from '../utils/money';
import type { DataResponse, SessionUser } from '../types/catalog';

const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe a senha.'),
});

const registerSchema = z
  .object({
    email: z.string().trim().email('Informe um e-mail válido.'),
    emailConfirm: z.string().trim().min(1, 'Confirme o e-mail.'),
    firstName: z.string().trim().min(2, 'Informe o nome.'),
    lastName: z.string().trim().min(2, 'Informe o sobrenome.'),
    password: z
      .string()
      .min(8, 'A senha deve ter pelo menos 8 caracteres.')
      .regex(/[A-Za-z]/, 'Inclua ao menos uma letra.')
      .regex(/[0-9]/, 'Inclua ao menos um número.'),
    acceptedTerms: z.boolean().refine((value) => value, 'Aceite os termos de uso e a política de privacidade.'),
  })
  .refine((value) => value.email.toLowerCase() === value.emailConfirm.toLowerCase(), {
    message: 'Os e-mails não coincidem.',
    path: ['emailConfirm'],
  });

function nextPath(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/admin')) return raw;
  return '/minha-conta';
}

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const destination = nextPath(params.get('next'));
  const { refreshUser } = useShop();
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });

  async function submit(values: z.infer<typeof loginSchema>) {
    setError('');
    try {
      await apiSend<DataResponse<SessionUser>>('/api/auth/login', 'POST', values);
      await refreshUser();
      track('login_success', { path: '/login' });
      navigate(destination);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível entrar.');
    }
  }

  async function enterWithGoogle(credential: string) {
    setError('');
    try {
      await apiSend<DataResponse<SessionUser>>('/api/auth/google', 'POST', { credential });
      await refreshUser();
      track('login_success', { path: '/login' });
      navigate(destination);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível entrar com o Google.');
    }
  }

  return (
    <AuthShell title="Que bom ter você de volta" subtitle="Entre para acompanhar seus pedidos, rever favoritos e deixar suas próximas escolhas sempre por perto.">
      <GoogleAuthButton onCredential={(credential) => void enterWithGoogle(credential)} onError={setError} />
      {error ? <p role="alert" className="mt-3 text-sm text-magenta-700">{error}</p> : null}
      <p className="my-4 text-center text-xs tracking-wide text-ink-500 uppercase">ou</p>
      <form className="space-y-4" onSubmit={form.handleSubmit(submit)} noValidate>
        <Field label="E-mail" error={form.formState.errors.email?.message}>
          <input type="email" autoComplete="username" className="field" {...form.register('email')} />
        </Field>
        <Field label="Senha" error={form.formState.errors.password?.message}>
          <div className="relative"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="field pr-12" {...form.register('password')} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        </Field>
        <button type="submit" className="btn-cart" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Entrando…' : 'Entrar na minha conta'}
        </button>
      </form>
      <p className="mt-4 text-sm">
        Ainda não tem conta?{' '}
        <Link to={params.get('next') ? `/cadastro?next=${encodeURIComponent(destination)}` : '/cadastro'} className="text-link">
          Cadastre-se
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const destination = nextPath(params.get('next'));
  const { refreshUser } = useShop();
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.input<typeof registerSchema>>({ resolver: zodResolver(registerSchema), defaultValues: { acceptedTerms: false } });
  const termsAccepted = form.watch('acceptedTerms') === true;

  async function submit(values: z.input<typeof registerSchema>) {
    setError('');
    try {
      await apiSend('/api/auth/register', 'POST', {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        password: values.password,
        acceptedTerms: values.acceptedTerms,
      });
      await refreshUser();
      track('sign_up', { path: '/cadastro' });
      navigate(destination);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível criar a conta.');
    }
  }

  async function enterWithGoogle(credential: string) {
    if (!termsAccepted) {
      setError('Aceite os termos de uso e a política de privacidade antes de continuar.');
      return;
    }
    setError('');
    try {
      await apiSend<DataResponse<SessionUser>>('/api/auth/google', 'POST', { credential, acceptedTerms: true });
      await refreshUser();
      track('sign_up', { path: '/cadastro' });
      navigate(destination);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível criar a conta com o Google.');
    }
  }

  return (
    <AuthShell title="Crie sua conta" subtitle="Um espaço só seu para acompanhar pedidos, guardar favoritos e voltar aos produtos que ama.">
      {error ? <p role="alert" className="mt-3 text-sm text-magenta-700">{error}</p> : null}
      <form className="space-y-4" onSubmit={form.handleSubmit(submit)} noValidate>
        <Field label="E-mail" error={form.formState.errors.email?.message}>
          <input type="email" autoComplete="email" placeholder="voce@exemplo.com" className="field" {...form.register('email')} />
        </Field>
        <Field label="Confirmar e-mail" error={form.formState.errors.emailConfirm?.message}>
          <input type="email" autoComplete="email" placeholder="Digite seu e-mail novamente" className="field" {...form.register('emailConfirm')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" error={form.formState.errors.firstName?.message}><input autoComplete="given-name" placeholder="Seu nome" className="field" {...form.register('firstName')} /></Field>
          <Field label="Sobrenome" error={form.formState.errors.lastName?.message}><input autoComplete="family-name" placeholder="Seu sobrenome" className="field" {...form.register('lastName')} /></Field>
        </div>
        <Field label="Senha" error={form.formState.errors.password?.message}>
          <div className="relative"><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Crie uma senha segura" className="field pr-12" {...form.register('password')} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
          <span className="mt-1.5 block text-[11px] text-ink-500">Use pelo menos 8 caracteres, com uma letra e um número.</span>
        </Field>
        <label className="auth-terms flex items-start gap-3 rounded-2xl p-3.5 text-xs leading-5 text-ink-700">
          <input type="checkbox" className="mt-1 shrink-0" {...form.register('acceptedTerms')} />
          <span>Li e aceito os <Link to="/pagina/termos" target="_blank" rel="noreferrer" className="font-semibold text-magenta-700 underline underline-offset-2">Termos de Uso</Link> e a <Link to="/pagina/privacidade" target="_blank" rel="noreferrer" className="font-semibold text-magenta-700 underline underline-offset-2">Política de Privacidade</Link>.</span>
        </label>
        {form.formState.errors.acceptedTerms ? <p role="alert" className="-mt-3 text-xs text-magenta-700">{form.formState.errors.acceptedTerms.message}</p> : null}
        <button type="submit" className="btn-cart" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Criando sua conta…' : 'Criar minha conta'}
        </button>
      </form>
      <div className="auth-divider my-5"><span>ou continue com</span></div>
      <GoogleAuthButton onCredential={(credential) => void enterWithGoogle(credential)} onError={setError} />
      <p className="mt-5 text-center text-xs leading-5 text-ink-500"><ShieldCheck size={15} className="mr-1 inline text-emerald-700" />Seus dados são tratados com cuidado e segurança.</p>
      <p className="mt-4 text-sm">Já tem uma conta? <Link to={params.get('next') ? `/login?next=${encodeURIComponent(destination)}` : '/login'} className="font-semibold text-magenta-700 underline underline-offset-4">Entrar</Link></p>
    </AuthShell>
  );
}

export function AccountPage() {
  const { user, authLoading, logout, favorites } = useShop();
  const orders = useMyOrders();
  const [params] = useSearchParams();
  const showDetails = params.get('secao') === 'dados';
  const navigate = useNavigate();
  const [exitError, setExitError] = useState('');
  const [leaving, setLeaving] = useState(false);
  if (authLoading) return <main className="store-wrap py-12 text-ink-500" role="status">Carregando sua conta…</main>;
  if (!user) return <LoginPage />;

  const name = user.name.trim();
  const displayName = name.includes('@') ? '' : name;
  const initial = (displayName || user.email).charAt(0).toUpperCase() || 'Y';

  async function signOut() {
    setLeaving(true);
    setExitError('');
    try {
      await logout();
      navigate('/');
    } catch {
      setExitError('Não foi possível sair. Tente novamente.');
      setLeaving(false);
    }
  }

  return (
    <main className="customer-account store-wrap py-6 sm:py-9">
      <header className="customer-account-heading">
        <h1 className="type-title">Minha conta</h1>
        <Link to="/produtos" className="text-link inline-flex min-h-11 items-center gap-2 text-sm">
          Continuar comprando <ArrowRight size={16} aria-hidden />
        </Link>
      </header>

      <div className="customer-account-layout">
        <aside aria-label="Dados e atalhos da conta" className="customer-account-sidebar">
          <div className="customer-account-profile">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15 text-lg font-semibold text-white" aria-hidden>{initial}</span>
            <div className="min-w-0">
              <h2 className="break-words text-sm font-semibold">{displayName || 'Dados da conta'}</h2>
              <p className="mt-0.5 break-all text-xs text-white/85">{user.email}</p>
            </div>
          </div>
          <nav aria-label="Atalhos da conta" className="customer-account-shortcuts">
            <Link to="/minha-conta" className="account-action" aria-current={showDetails ? undefined : 'page'}><Package size={17} aria-hidden /> Pedidos</Link>
            <Link to="/minha-conta?secao=dados" className="account-action" aria-current={showDetails ? 'page' : undefined}><UserRound size={17} aria-hidden /> Dados pessoais</Link>
            <Link to="/favoritos" className="account-action"><Heart size={17} aria-hidden /> Favoritos <span className="ml-auto text-xs text-ink-700">{favorites.length}</span></Link>
            <Link to="/pagina/contato" className="account-action"><Mail size={17} aria-hidden /> Ajuda <ChevronRight size={15} className="ml-auto" aria-hidden /></Link>
            {user.role === 'ADMIN' && <Link to="/admin" className="account-action"><UserRound size={17} aria-hidden /> Painel da loja <ChevronRight size={15} className="ml-auto" aria-hidden /></Link>}
          </nav>
          <div className="border-t border-blush-100 p-2">
            <button type="button" className="account-action w-full" disabled={leaving} onClick={() => void signOut()}>
              <LogOut size={17} aria-hidden /> {leaving ? 'Saindo…' : 'Sair da conta'}
            </button>
            {exitError && <p role="alert" className="px-3 pb-2 text-xs text-magenta-700">{exitError}</p>}
          </div>
        </aside>
        {showDetails ? <AccountDetails key={user.id} user={user} /> : <OrdersPreview orders={orders} />}
      </div>
    </main>
  );
}

function formatOrderDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function orderItemsText(items: { quantity: number; name: string }[]) {
  const names = items.slice(0, 2).map((item) => `${item.quantity}× ${item.name}`);
  const extra = items.length - names.length;
  const rest = extra === 1 ? 'e mais 1 item' : `e mais ${extra} itens`;
  return extra > 0 ? `${names.join(', ')} ${rest}` : names.join(', ');
}

export function OrdersPage() {
  const { user, authLoading } = useShop();
  const orders = useMyOrders(true);
  if (authLoading) return <main className="store-wrap py-12">Carregando…</main>;
  return (
    <main className="store-wrap max-w-3xl py-8">
      {!user && (
        <p className="mb-6 rounded-2xl bg-blush-50 p-4 text-sm leading-6 text-ink-700">
          Aqui aparecem as compras feitas sem login neste navegador. Limpar os cookies remove o acesso.
          {' '}<Link to="/login?next=/pedidos" className="text-link font-semibold underline">Entrar para ver pedidos da conta</Link>
        </p>
      )}
      <OrdersPreview orders={orders} />
    </main>
  );
}

function OrdersPreview({ orders }: { orders: ReturnType<typeof useMyOrders> }) {
  const list = orders.data?.data ?? [];
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const statuses = [...new Set(list.map(order => order.orderStatus))];
  const currentFilter = statuses.includes(filter) ? filter : 'all';
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
  const term = normalize(search.trim());
  const visible = list.filter(order => {
    const matchesStatus = currentFilter === 'all' || order.orderStatus === currentFilter;
    const matchesSearch = !term || [order.orderNumber, ...order.items.map(item => item.name)].some(value => normalize(value).includes(term));
    return matchesStatus && matchesSearch;
  });

  return (
    <section id="meus-pedidos" aria-labelledby="account-orders-title" className="min-w-0 scroll-mt-40">
      <div className="customer-orders-toolbar">
        <div>
          <h2 id="account-orders-title" className="text-2xl font-semibold tracking-tight">Meus pedidos</h2>
          {orders.data && <p className="mt-0.5 text-sm text-ink-700">{list.length} {list.length === 1 ? 'pedido registrado' : 'pedidos registrados'}</p>}
        </div>
        {list.length > 0 && (
          <div className="customer-orders-tools">
            <label className="relative min-w-0 flex-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
              <input type="search" aria-label="Buscar por produto ou número do pedido" placeholder="Buscar pedido" className="field min-h-11 bg-white pl-9" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            {statuses.length > 1 && (
              <label className="min-w-0">
                <span className="sr-only">Status</span>
                <select aria-label="Status do pedido" className="field min-h-11 min-w-0 bg-white" value={currentFilter} onChange={event => setFilter(event.target.value)}>
                  <option value="all">Todos</option>
                  {statuses.map(status => <option key={status} value={status}>{orderStatusLabel[status] ?? status}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
      </div>

      {orders.isLoading && <p role="status" className="rounded-2xl border border-blush-200 bg-white p-5 text-sm text-ink-700">Carregando seus pedidos…</p>}
      {orders.isError && (
        <div role="alert" className="rounded-2xl border border-blush-200 bg-white p-5 text-sm">
          <p>Não foi possível carregar os pedidos.</p>
          <button type="button" className="page-button mt-3" onClick={() => void orders.refetch()}>Tentar novamente</button>
        </div>
      )}
      {orders.isSuccess && list.length === 0 && (
        <div className="rounded-2xl border border-blush-200 bg-white p-6 sm:p-8">
          <ShoppingBag size={24} className="text-magenta-700" aria-hidden />
          <h3 className="mt-3 text-lg font-semibold">Você ainda não tem pedidos</h3>
          <p className="mt-1 text-sm leading-6 text-ink-700">Suas compras aparecerão aqui assim que um pedido for registrado.</p>
          <Link to="/produtos" className="btn-cart mt-4 max-w-48">Explorar produtos</Link>
        </div>
      )}
      {orders.isSuccess && list.length > 0 && visible.length === 0 && (
        <div className="rounded-xl border border-blush-200 bg-white p-5">
          <p role="status" className="text-sm">Nenhum pedido corresponde à busca.</p>
          <button type="button" className="text-link min-h-11 text-sm" onClick={() => { setSearch(''); setFilter('all'); }}>Limpar filtros</button>
        </div>
      )}
      {visible.length > 0 && (
        <ul className="grid gap-3">
          {visible.map(order => {
            const status = order.orderStatus;
            const statusClass = ['PAID_AWAITING_PROCESSING', 'DELIVERED'].includes(status)
              ? 'order-status-paid'
              : status === 'CANCELLED' ? 'order-status-muted' : '';

            return (
              <li key={order.id}>
                <article className="customer-order">
                  <header className="customer-order-heading">
                    <div className="min-w-0">
                      <h3 className={`order-status text-xs ${statusClass}`}>{orderStatusLabel[status] ?? status}</h3>
                      <p className="mt-1 break-words text-xs text-ink-700">Pedido {order.orderNumber} · {formatOrderDate(order.createdAt)}</p>
                    </div>
                    <span className="customer-order-total">{formatBRL(order.totalCents)}</span>
                  </header>
                  {order.items.length > 0 && (
                    <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <div className="flex shrink-0 gap-1.5 [&>span]:size-12 [&>span]:rounded-lg [&>span]:p-0.5 sm:[&>span]:size-16">
                        {order.items.slice(0, 2).map(item => <LineThumb key={item.id} name={item.name} imageUrl={item.imageUrl} categorySlug={item.categorySlug} />)}
                      </div>
                      <p className="min-w-0 break-words text-sm leading-5 text-ink-700">{orderItemsText(order.items)}</p>
                    </div>
                  )}
                  <div className="flex justify-end border-t border-blush-100 px-4 py-1 sm:px-5">
                    <Link to={`/pedido/${order.id}`} className="text-link inline-flex min-h-11 items-center gap-2 text-sm font-semibold" aria-label={`Ver detalhes do pedido ${order.orderNumber}`}>
                      Ver detalhes <ArrowRight size={15} aria-hidden />
                    </Link>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="store-wrap py-8 sm:py-12">
      <div className="auth-layout mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-blush-200 bg-white lg:grid-cols-[.82fr_1fr]">
        <div className="auth-story relative flex min-h-36 flex-col justify-between overflow-hidden bg-magenta-900 p-6 text-white sm:min-h-44 sm:p-8 lg:min-h-[620px] lg:p-10">
          <Sparkles size={25} className="text-gold-300" strokeWidth={1.3} />
          <div className="relative z-10 py-2 lg:py-12"><p className="text-[10px] tracking-[.18em] text-gold-300 uppercase">Beleza que acompanha você</p><h2 className="mt-2 font-sans text-3xl leading-tight sm:mt-4 sm:text-4xl lg:mt-5 lg:text-5xl">Seu cuidado.<br /><em>Seu momento.</em></h2><p className="mt-3 hidden max-w-xs text-sm leading-7 text-white/75 lg:block">Um espaço especial para acompanhar cada pedido e guardar tudo o que combina com você.</p></div>
          <p className="relative z-10 hidden text-xs text-white/60 lg:block">Makes, cosméticos e acessórios · Yo Beauty</p>
        </div>
        <div className="auth-form-panel p-6 sm:p-10 lg:p-12"><p className="workspace-eyebrow mb-3">Bem-vinda à Yo Beauty</p><h1 className="type-title !text-4xl">{title}</h1><p className="mt-3 mb-7 text-sm leading-6 text-ink-500">{subtitle}</p>{children}</div>
      </div>
    </main>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      {label}
      <div className="mt-1">{children}</div>
      {error ? <span className="mt-1 block text-xs text-magenta-700">{error}</span> : null}
    </label>
  );
}
