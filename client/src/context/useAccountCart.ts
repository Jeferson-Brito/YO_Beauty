import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { notify } from '../components/feedback/Toast';
import { ApiError, apiGet, apiSend } from '../services/api';
import type { DataResponse } from '../types/catalog';
import type { CartLine } from './ShopContext';

export type CartOperation =
  | { kind: 'add'; line: CartLine }
  | { kind: 'merge'; lines: CartLine[] }
  | { kind: 'quantity'; lineId: string; quantity: number }
  | { kind: 'remove'; lineId: string }
  | { kind: 'clear' };

type Change = { id: string; operation: CartOperation };
type CartSnapshot = { lines: CartLine[]; appliedIds: string[] };
export type GuestCart = { id: string; lines: CartLine[] };

export function applyCartOperation(lines: CartLine[], operation: CartOperation): CartLine[] {
  if (operation.kind === 'clear') return [];
  if (operation.kind === 'remove') return lines.filter(line => line.id !== operation.lineId);
  if (operation.kind === 'quantity') return lines.map(line => line.id === operation.lineId ? { ...line, quantity: operation.quantity } : line);
  const next = new Map(lines.map(line => [line.id, line]));
  for (const line of operation.kind === 'add' ? [operation.line] : operation.lines) {
    const previous = next.get(line.id);
    next.set(line.id, { ...line, quantity: Math.min(9999, line.quantity + (previous?.quantity ?? 0)) });
  }
  return [...next.values()];
}

export function useAccountCart(userId: string | undefined, guest: GuestCart, consumeGuest: (id: string) => void) {
  const client = useQueryClient();
  const key = ['account-cart', userId] as const;
  const cart = useQuery({
    queryKey: key,
    enabled: Boolean(userId),
    queryFn: () => apiGet<DataResponse<CartSnapshot>>('/api/cart'),
    refetchOnWindowFocus: true,
  });
  const attempted = useRef('');
  const [retryCount, setRetryCount] = useState(0);
  const [mergeError, setMergeError] = useState('');
  const change = useMutation({
    mutationKey: key,
    scope: { id: 'cart:' + userId },
    mutationFn: (entry: Change) => apiSend<DataResponse<CartSnapshot>>('/api/cart', 'PATCH', { ...entry, userId }),
    retry: (attempt, error) => attempt < 2 && (!(error instanceof ApiError) || error.status >= 500),
    onMutate: async () => { await client.cancelQueries({ queryKey: key }); },
    onSuccess: (data, entry) => {
      client.setQueryData(key, data);
      if (entry.operation.kind === 'merge') {
        consumeGuest(entry.id);
        setMergeError('');
        notify('Carrinho atualizado com os itens deste navegador.');
      }
      if (entry.operation.kind === 'add') notify('Produto adicionado ao carrinho.');
      if (entry.operation.kind === 'remove') notify('Produto removido do carrinho.', 'info');
    },
    onError: (error, entry) => {
      const message = error instanceof ApiError ? error.message : 'Não foi possível sincronizar o carrinho. Tente novamente.';
      if (entry.operation.kind === 'merge') setMergeError(message);
      notify(message, 'warning');
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const { mutate } = change;
  const pending = useMutationState<Change | undefined>({
    filters: { mutationKey: key, exact: true, status: 'pending' },
    select: mutation => mutation.state.variables as Change | undefined,
  });

  const snapshot = cart.data?.data;
  useEffect(() => {
    if (!userId || !snapshot || !guest.lines.length) return;
    const attempt = userId + ':' + guest.id + ':' + retryCount;
    if (attempted.current === attempt) return;
    attempted.current = attempt;
    if (snapshot.appliedIds.includes(guest.id)) consumeGuest(guest.id);
    else mutate({ id: guest.id, operation: { kind: 'merge', lines: guest.lines } });
  }, [userId, snapshot, guest, mutate, consumeGuest, retryCount]);

  useEffect(() => setMergeError(''), [userId]);

  const lines = pending.reduce<CartLine[]>((stored, entry) => (
    !entry || snapshot?.appliedIds.includes(entry.id) ? stored : applyCartOperation(stored, entry.operation)
  ), snapshot?.lines ?? []);

  return {
    lines,
    ready: Boolean(snapshot && (!guest.lines.length || snapshot.appliedIds.includes(guest.id))),
    loading: cart.isLoading || (Boolean(snapshot && guest.lines.length) && !mergeError),
    error: mergeError || (cart.isError ? 'Não foi possível carregar o carrinho da conta.' : ''),
    retry: () => { setMergeError(''); setRetryCount(count => count + 1); void cart.refetch(); },
    change: (operation: CartOperation) => mutate({ id: crypto.randomUUID(), operation }),
  };
}
