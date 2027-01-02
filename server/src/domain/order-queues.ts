import type { OrderStatus, Prisma } from '@prisma/client';

export const unpaidStatuses: OrderStatus[] = ['CONFIRMED', 'AWAITING_PAYMENT'];

export function expiringReservations(now: Date): Prisma.OrderWhereInput {
  return {
    orderStatus: 'AWAITING_PAYMENT',
    paymentStatus: 'PENDING',
    reservationExpiresAt: { gt: now, lte: new Date(now.getTime() + 86_400_000) },
  };
}
