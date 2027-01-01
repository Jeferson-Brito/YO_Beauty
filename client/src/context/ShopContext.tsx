import { notify } from '../components/feedback/Toast';
import { applyCartOperation, useAccountCart, type CartOperation, type GuestCart } from './useAccountCart';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiGet, apiSend } from '../services/api';
import { track } from '../services/analytics';
import type { DataResponse, HomeData, ProductCard, SessionUser } from '../types/catalog';

type Selection = [string, string][];
export type CartLine = {
  productId?: string;
  selection?: Selection;
  id: string;
  slug: string;
  name: string;
  unitPriceCents: number;
  imageUrl: string | null;
  quantity: number;
};

type ShopContextValue = {
  user: SessionUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  cart: CartLine[];
  cartCount: number;
  cartLoading: boolean;
  cartError: string;
  retryCart: () => void;
  addToCart: (product: ProductCard, quantity?: number, selection?: Selection) => boolean;
  updateQuantity: (id: string, quantity: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
};

const ShopContext = createContext<ShopContextValue | null>(null);
const CART_KEY = 'yb_cart';
const FAVORITE_KEY = 'yb_favorites';

function makeLine(product: ProductCard, quantity: number, selection: Selection): CartLine {
  return {
    id: selection.length ? JSON.stringify([product.id, selection]) : product.id,
    productId: product.id,
    selection,
    slug: product.slug,
    name: product.name,
    unitPriceCents: product.effectivePriceCents,
    imageUrl: product.coverImageUrl,
    quantity,
  };
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: ['me'],
    retry: false,
    queryFn: async () => {
      const response = await fetch('/api/auth/me', { credentials: 'include' });
      if (response.status === 401) return null;
      if (!response.ok) throw new Error('Não foi possível consultar a sessão.');
      const body = (await response.json()) as DataResponse<SessionUser>;
      return body.data;
    },
  });
  const [guest, setGuest] = useState<GuestCart>(() => {
    const saved = readJson<GuestCart | CartLine[]>(CART_KEY, []);
    return Array.isArray(saved) ? { id: crypto.randomUUID(), lines: saved } : saved;
  });
  const consumeGuest = useCallback((id: string) => setGuest(previous =>
    previous.id === id ? { id: crypto.randomUUID(), lines: [] } : previous,
  ), []);
  const account = useAccountCart(session.data?.id, guest, consumeGuest);
  const cart = session.data ? account.lines : guest.lines;
  const [favorites, setFavorites] = useState<string[]>(() => readJson<string[]>(FAVORITE_KEY, []));

  useEffect(() => localStorage.setItem(CART_KEY, JSON.stringify(guest)), [guest]);
  useEffect(() => localStorage.setItem(FAVORITE_KEY, JSON.stringify(favorites)), [favorites]);

  const value = useMemo<ShopContextValue>(() => {
    function updateCart(operation: CartOperation) {
      if (session.isLoading || (session.data && !account.ready)) {
        notify(account.error || 'Aguarde enquanto sincronizamos o carrinho da sua conta.', 'warning');
        return false;
      }
      if (session.data) account.change(operation);
      else {
        setGuest(current => ({ ...current, id: crypto.randomUUID(), lines: applyCartOperation(current.lines, operation) }));
        if (operation.kind === 'add') notify('Produto adicionado ao carrinho.');
        if (operation.kind === 'remove') notify('Produto removido do carrinho.', 'info');
      }
      return true;
    }
    const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
    return {
      user: session.data ?? null,
      authLoading: session.isLoading,
      refreshUser: async () => {
        await queryClient.invalidateQueries({ queryKey: ['me'] });
      },
      logout: async () => {
        await apiSend('/api/auth/logout', 'POST');
        await queryClient.invalidateQueries({ queryKey: ['me'] });
      },
      cart,
      cartCount,
      cartLoading: session.isLoading || Boolean(session.data && account.loading),
      cartError: session.data ? account.error : '',
      retryCart: account.retry,
      addToCart: (product, quantity = 1, selection = []) => {
        if ((product.variants?.length ?? 0) !== selection.length) return false;
        if (!product.inStock || !Number.isSafeInteger(quantity) || quantity < 1) return false;
        if (!updateCart({ kind: 'add', line: makeLine(product, quantity, selection) })) return false;
        track('add_to_cart', { productId: product.id, properties: { quantity } });
        return true;
      },
      updateQuantity: (id, quantity) => {
        if (quantity <= 0) track('remove_from_cart', { productId: cart.find(row => row.id === id)?.productId ?? id, properties: { quantity: 1 } });
        updateCart(quantity <= 0 ? { kind: 'remove', lineId: id } : { kind: 'quantity', lineId: id, quantity });
      },
      removeFromCart: (id) => {
        track('remove_from_cart', { productId: cart.find(row => row.id === id)?.productId ?? id, properties: { quantity: 1 } });
        updateCart({ kind: 'remove', lineId: id });
      },
      clearCart: () => { updateCart({ kind: 'clear' }); },
      favorites,
      toggleFavorite: (id) => {
        notify(favorites.includes(id) ? 'Removido dos favoritos.' : 'Adicionado aos favoritos.', 'info');
        setFavorites((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
      },
      isFavorite: (id) => favorites.includes(id),
    };
  }, [cart, favorites, queryClient, session.data, session.isLoading, account]);

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const context = useContext(ShopContext);
  if (!context) throw new Error('useShop precisa estar dentro do ShopProvider.');
  return context;
}

export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: () => apiGet<DataResponse<HomeData>>('/api/home'),
    staleTime: 30_000,
  });
}
