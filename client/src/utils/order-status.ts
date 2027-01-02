export const orderStatusLabel: Record<string, string> = {
  CONFIRMED: 'Pedido recebido',
  AWAITING_PAYMENT: 'Aguardando pagamento',
  PAID_AWAITING_PROCESSING: 'Pago, aguardando preparo',
  PROCESSING: 'Em preparação',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
};

export const orderQueues = [
  { label: 'Confirmar pagamentos', status: 'AWAITING_PAYMENT' },
  { label: 'Separar pedidos', status: 'PAID_AWAITING_PROCESSING' },
  { label: 'Preparar envios', status: 'PROCESSING' },
  { label: 'Acompanhar entregas', status: 'SHIPPED' },
];

export const orderNextAction: Record<string, string> = {
  CONFIRMED: 'Confirmar pagamento',
  AWAITING_PAYMENT: 'Confirmar pagamento',
  PAID_AWAITING_PROCESSING: 'Iniciar preparo',
  PROCESSING: 'Marcar como enviado',
  SHIPPED: 'Marcar como entregue',
};

export const isOrderAwaitingPayment = (status: string) => status === 'CONFIRMED' || status === 'AWAITING_PAYMENT';

export function reservationDeadline(value: string) {
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
