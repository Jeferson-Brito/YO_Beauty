import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { OrderProgress } from '../components/orders/OrderProgress';
import { ApiError, apiSend } from '../services/api';
import type { DataResponse } from '../types/catalog';
import { reservationDeadline } from '../utils/order-status';

type TrackedOrder = { orderNumber: string; orderStatus: string; createdAt: string; reservationExpiresAt?: string | null; reservationExpiredAt?: string | null };

export function OrderTrackingPage() {
  const { id } = useParams();
  const { hash } = useLocation();
  const token = hash.slice(1);
  const valid = Boolean(id && /^[a-f0-9]{64}$/.test(token));
  const tracking = useQuery({
    queryKey: ['order-tracking', id, token],
    enabled: valid,
    gcTime: 0,
    retry: false,
    queryFn: () => apiSend<DataResponse<TrackedOrder>>(`/api/orders/${id}/track`, 'POST', { token }),
    refetchInterval: query => query.state.data?.data.orderStatus === 'AWAITING_PAYMENT' ? 15_000 : false,
  });
  const order = tracking.data?.data;
  const invalidLink = !valid || (tracking.error instanceof ApiError && tracking.error.status === 404);

  return (
    <main className="store-wrap max-w-3xl py-8 sm:py-10">
      <h1 className="type-title">Acompanhe seu pedido</h1>
      <div className="mt-6 rounded-3xl border border-blush-200 bg-white p-4 sm:p-6">
        {order ? (
          <>
            <p className="font-medium">Pedido {order.orderNumber}</p>
            {order.orderStatus === 'CANCELLED' && <p className="mt-1 text-sm text-ink-700">{order.reservationExpiredAt ? 'Reserva expirada' : 'Pedido cancelado'}</p>}
            {order.orderStatus === 'AWAITING_PAYMENT' && order.reservationExpiresAt &&
              <p className="mt-2 text-sm">Itens reservados até {reservationDeadline(order.reservationExpiresAt)}.</p>}
            <OrderProgress status={order.orderStatus} />
          </>
        ) : invalidLink ? (
          <p>Este link de acompanhamento é inválido. Confira o endereço ou <Link className="text-link" to="/pagina/contato">fale com a loja</Link>.</p>
        ) : tracking.isError ? (
          <div>
            <p>Não foi possível consultar o pedido agora.</p>
            <button className="page-button mt-3" type="button" onClick={() => void tracking.refetch()}>Tentar novamente</button>
          </div>
        ) : <p role="status">Consultando o pedido…</p>}
      </div>
    </main>
  );
}
