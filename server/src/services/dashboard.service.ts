import { DateTime } from 'luxon';
import { prisma } from '../config/prisma';
import { averageDaysBetweenPurchases, classifyCustomer, parseLoyaltyRules, type CustomerSegment } from '../domain/loyalty';
import { countOrdersByStatus, isRevenueOrder, percentChange, conversionRate } from '../domain/metrics';
import { anchoredCards, previousEquivalent, resolvePeriod, type PeriodPreset, type TimeRange } from '../domain/periods';
import { salesRepository } from '../repositories/sales.repository';
import { expiringReservations, unpaidStatuses } from '../domain/order-queues';

const SEGMENTS: CustomerSegment[] = ['NEW', 'FIRST_PURCHASE', 'RECURRING', 'VIP', 'INACTIVE'];

function daysOf(range: TimeRange): string[] {
  const days: string[] = [];
  let cursor = DateTime.fromJSDate(range.start, { zone: range.timeZone }).startOf('day');
  const end = DateTime.fromJSDate(range.end, { zone: range.timeZone });
  while (cursor < end) {
    const iso = cursor.toISODate();
    if (iso) days.push(iso);
    cursor = cursor.plus({ days: 1 });
  }
  return days;
}

function orderFilter(start: Date, end: Date) {
  return { createdAt: { gte: start, lt: end }, orderStatus: { not: 'CANCELLED' as const } };
}

function paymentValue(order: { orderStatus: string; paymentStatus: string; totalCents: number; refundedAmountCents: number }) {
  if (order.orderStatus === 'CANCELLED') return { paid: 0, pending: 0 };
  if (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED') {
    return { paid: Math.max(0, order.totalCents - order.refundedAmountCents), pending: 0 };
  }
  return { paid: 0, pending: order.paymentStatus === 'PENDING' && unpaidStatuses.some(status => status === order.orderStatus) ? order.totalCents : 0 };
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  if (/[",\n\r]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

export const dashboardService = {
  async build(input: { preset: PeriodPreset; startDate?: string; endDate?: string }) {
    const settings = await prisma.storeSettings.findUniqueOrThrow({ where: { id: 'default' } });
    const range = resolvePeriod(input.preset, {
      timeZone: settings.timezone,
      startDate: input.startDate,
      endDate: input.endDate,
    });
    const previous = previousEquivalent(range);
    const cards = await cardWindows(range);
    const current = await salesRepository.summarizeConfirmed(range.start, range.end);
    const previousSales = await salesRepository.summarizeConfirmed(previous.start, previous.end);
    const created = await prisma.order.findMany({
      where: { createdAt: { gte: range.start, lt: range.end } },
      select: { orderStatus: true, paymentStatus: true, totalCents: true, refundedAmountCents: true },
    });
    const counts = countOrdersByStatus(created);
    const confirmedPayments = created.filter(order => order.orderStatus !== 'CANCELLED' &&
      (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED'));
    const pendingPayments = created.filter(order => unpaidStatuses.some(status => status === order.orderStatus) &&
      order.paymentStatus === 'PENDING');
    const [queues, expiring] = await Promise.all([
      prisma.order.groupBy({ by: ['orderStatus'], _count: { _all: true } }),
      prisma.order.count({ where: expiringReservations(new Date()) }),
    ]);
    const queueCounts = new Map(queues.map(row => [row.orderStatus, row._count._all]));
    const registeredCustomers = await prisma.user.count({ where: { role: 'CLIENT' } });
    const newCustomers = await prisma.user.count({
      where: { role: 'CLIENT', createdAt: { gte: range.start, lt: range.end } },
    });
    const loyalty = await loyaltySnapshot(range, settings.loyaltyRules);
    const traffic = await trafficSnapshot(range);
    const series = await dailySeries(range);
    const rankings = await rankingsOf(range);
    const stock = await stockSnapshot(settings.lowStockThreshold);

    return {
      period: {
        preset: input.preset,
        start: range.start.toISOString(),
        end: range.end.toISOString(),
        referenceDate: range.referenceDate,
        timeZone: range.timeZone,
        previousStart: previous.start.toISOString(),
        previousEnd: previous.end.toISOString(),
      },
      cards: {
        day: cards.day,
        week: cards.week,
        month: cards.month,
        total: cards.total,
      },
      summary: {
        paidCents: confirmedPayments.reduce((total, order) => total + paymentValue(order).paid, 0),
        paidCount: confirmedPayments.length,
        pendingCents: pendingPayments.reduce((total, order) => total + order.totalCents, 0),
        pendingCount: pendingPayments.length,
        revenueCents: current.revenueCents,
        revenueChange: percentChange(current.revenueCents, previousSales.revenueCents),
        confirmedOrders: current.confirmedOrders,
        confirmedOrdersChange: percentChange(current.confirmedOrders, previousSales.confirmedOrders),
        averageTicketCents: current.averageTicketCents,
        ticketChange: percentChange(current.averageTicketCents, previousSales.averageTicketCents),
        createdOrders: counts.created,
        cancelled: counts.cancelled,
        processing: counts.processing,
        registeredCustomers,
        newCustomers,
        buyers: current.distinctCustomers,
        recurringCustomers: loyalty.recurringCustomers,
        recurringInPeriod: loyalty.recurringInPeriod,
        visitors: traffic.visitors,
        sessions: traffic.sessions,
        pageViews: traffic.pageViews,
        conversion: conversionRate(current.distinctCustomers, traffic.visitors),
      },
      operations: {
        pending: unpaidStatuses.reduce((count, status) => count + (queueCounts.get(status) ?? 0), 0),
        expiring,
        preparing: queueCounts.get('PAID_AWAITING_PROCESSING') ?? 0,
        shipping: queueCounts.get('PROCESSING') ?? 0,
      },
      series,
      productsByQuantity: rankings.byQuantity,
      productsByRevenue: rankings.byRevenue,
      categories: rankings.categories,
      loyalty: {
        segments: loyalty.segments,
        averageDaysBetweenPurchases: loyalty.averageDaysBetweenPurchases,
      },
      stock,
    };
  },

  async csv(input: { preset: PeriodPreset; startDate?: string; endDate?: string }) {
    const report = await this.build(input);
    const lines = [
      ['data_criacao', 'valor_pedidos_centavos', 'pedidos_ativos', 'pagamentos_confirmados_centavos', 'valor_pendente_centavos'].join(','),
      ...report.series.map(row => [row.date, row.revenueCents, row.confirmedOrders, row.paidCents, row.pendingCents].map(csvCell).join(',')),
    ];
    return `\uFEFF${lines.join('\n')}\n`;
  },
};

async function cardWindows(range: TimeRange) {
  const windows = anchoredCards(range.referenceDate, range.timeZone);
  const [day, previousDay, week, previousWeek, month, previousMonth, total] = await Promise.all([
    salesRepository.summarizeConfirmed(windows.day.start, windows.day.end),
    salesRepository.summarizeConfirmed(windows.previousDay.start, windows.previousDay.end),
    salesRepository.summarizeConfirmed(windows.week.start, windows.week.end),
    salesRepository.summarizeConfirmed(windows.previousWeek.start, windows.previousWeek.end),
    salesRepository.summarizeConfirmed(windows.month.start, windows.month.end),
    salesRepository.summarizeConfirmed(windows.previousMonth.start, windows.previousMonth.end),
    salesRepository.summarizeConfirmed(new Date(0), new Date('2999-01-01T00:00:00.000Z')),
  ]);
  return {
    day: { revenueCents: day.revenueCents, change: percentChange(day.revenueCents, previousDay.revenueCents) },
    week: { revenueCents: week.revenueCents, change: percentChange(week.revenueCents, previousWeek.revenueCents) },
    month: { revenueCents: month.revenueCents, change: percentChange(month.revenueCents, previousMonth.revenueCents) },
    total: { revenueCents: total.revenueCents, change: null },
    monthWindow: windows.month,
  };
}

async function dailySeries(range: TimeRange) {
  const orders = await prisma.order.findMany({
    where: orderFilter(range.start, range.end),
    select: { createdAt: true, totalCents: true, orderStatus: true, paymentStatus: true, refundedAmountCents: true },
  });
  const byDay = new Map<string, { revenueCents: number; confirmedOrders: number; paidCents: number; pendingCents: number }>();
  for (const order of orders) {
    if (!isRevenueOrder(order)) continue;
    const day = DateTime.fromJSDate(order.createdAt, { zone: range.timeZone }).toISODate();
    if (!day) continue;
    const bucket = byDay.get(day) ?? { revenueCents: 0, confirmedOrders: 0, paidCents: 0, pendingCents: 0 };
    const payment = paymentValue(order);
    bucket.revenueCents += order.totalCents;
    bucket.confirmedOrders++;
    bucket.paidCents += payment.paid;
    bucket.pendingCents += payment.pending;
    byDay.set(day, bucket);
  }
  return daysOf(range).map(date => ({ date, ...(byDay.get(date) ?? { revenueCents: 0, confirmedOrders: 0, paidCents: 0, pendingCents: 0 }) }));
}

async function rankingsOf(range: TimeRange) {
  const lines = await prisma.orderItem.findMany({
    where: { order: orderFilter(range.start, range.end) },
    select: {
      productNameSnapshot: true,
      skuSnapshot: true,
      productId: true,
      quantity: true,
      lineTotalCents: true,
      order: { select: { orderStatus: true, totalCents: true } },
      product: {
        select: {
          name: true,
          sku: true,
          categories: { where: { isPrimary: true }, select: { category: { select: { name: true } } } },
        },
      },
    },
  });
  const products = new Map<string, { name: string; sku: string; productId: string | null; quantity: number; revenueCents: number }>();
  const categories = new Map<string, { name: string; quantity: number; revenueCents: number }>();
  for (const line of lines) {
    if (!isRevenueOrder(line.order)) continue;
    const key = line.productId ?? line.skuSnapshot;
    const product = products.get(key) ?? {
      name: line.product?.name ?? line.productNameSnapshot, sku: line.product?.sku ?? line.skuSnapshot,
      productId: line.productId, quantity: 0, revenueCents: 0,
    };
    product.quantity += line.quantity;
    product.revenueCents += line.lineTotalCents;
    products.set(key, product);
    const categoryName = line.product?.categories[0]?.category.name ?? 'Sem categoria';
    const category = categories.get(categoryName) ?? { name: categoryName, quantity: 0, revenueCents: 0 };
    category.quantity += line.quantity;
    category.revenueCents += line.lineTotalCents;
    categories.set(categoryName, category);
  }
  const ranked = [...products.values()];
  return {
    byQuantity: [...ranked].sort((left, right) => right.quantity - left.quantity).slice(0, 5),
    byRevenue: [...ranked].sort((left, right) => right.revenueCents - left.revenueCents).slice(0, 5),
    categories: [...categories.values()].sort((left, right) => right.revenueCents - left.revenueCents).slice(0, 5),
  };
}

async function trafficSnapshot(range: TimeRange) {
  const [events, sessions] = await Promise.all([
    prisma.analyticsEvent.findMany({
      where: { occurredAt: { gte: range.start, lt: range.end }, eventType: { not: 'purchase' }, visitorId: { not: null } },
      select: { visitorId: true, eventType: true },
    }),
    prisma.analyticsSession.count({ where: { startedAt: { gte: range.start, lt: range.end } } }),
  ]);
  return {
    visitors: new Set(events.map((event) => event.visitorId)).size,
    sessions,
    pageViews: events.filter((event) => event.eventType === 'page_view').length,
  };
}

async function loyaltySnapshot(range: TimeRange, rulesValue: unknown) {
  const rules = parseLoyaltyRules(rulesValue);
  const reference = DateTime.fromISO(range.referenceDate, { zone: range.timeZone }).endOf('day').toJSDate();
  const orders = await prisma.order.findMany({
    where: { orderStatus: { not: 'CANCELLED' } },
    select: { userId: true, createdAt: true, orderStatus: true, totalCents: true },
  });
  const grouped = new Map<string, { spent: number; dates: Date[] }>();
  for (const order of orders) {
    if (!order.userId || !isRevenueOrder(order)) continue;
    const current = grouped.get(order.userId) ?? { spent: 0, dates: [] };
    current.spent += order.totalCents;
    current.dates.push(order.createdAt);
    grouped.set(order.userId, current);
  }
  const segments = Object.fromEntries(SEGMENTS.map((segment) => [segment, 0])) as Record<CustomerSegment, number>;
  let recurringCustomers = 0;
  let recurringInPeriod = 0;
  const averages: number[] = [];
  for (const customer of grouped.values()) {
    const confirmedOrders = customer.dates.length;
    const lastPaidAt = customer.dates.reduce((latest, date) => (date > latest ? date : latest));
    const segment = classifyCustomer({
      paidOrders: confirmedOrders,
      netSpentCents: customer.spent,
      lastPaidAt,
      referenceDate: reference,
      rules,
    });
    segments[segment] += 1;
    if (confirmedOrders >= 2) {
      recurringCustomers += 1;
      if (customer.dates.some((date) => date >= range.start && date < range.end)) recurringInPeriod += 1;
    }
    const average = averageDaysBetweenPurchases(customer.dates);
    if (average != null) averages.push(average);
  }
  const registered = await prisma.user.count({ where: { role: 'CLIENT' } });
  segments.NEW += Math.max(0, registered - grouped.size);
  return {
    segments,
    recurringCustomers,
    recurringInPeriod,
    averageDaysBetweenPurchases: averages.length === 0 ? null : averages.reduce((sum, value) => sum + value, 0) / averages.length,
  };
}

async function stockSnapshot(threshold: number) {
  const [low, out] = await Promise.all([
    prisma.product.findMany({
      where: { status: 'ACTIVE', stockQuantity: { gt: 0, lte: threshold } },
      select: { id: true, name: true, sku: true, stockQuantity: true },
      orderBy: { stockQuantity: 'asc' },
      take: 8,
    }),
    prisma.product.findMany({
      where: { status: 'ACTIVE', stockQuantity: 0 },
      select: { id: true, name: true, sku: true, stockQuantity: true },
      orderBy: { name: 'asc' },
      take: 8,
    }),
  ]);
  return { low, out };
}
