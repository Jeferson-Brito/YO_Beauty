import { shippingFor } from '../domain/shipping';
import { randomBytes } from 'node:crypto';
import type { OrderStatus, Prisma, Product } from '@prisma/client';
import { DateTime } from 'luxon';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { effectivePriceCents } from '../domain/pricing';
import { variantKey, variantStockOf } from '../domain/variant-stock';
import { expiringReservations, unpaidStatuses } from '../domain/order-queues';
import { AppError } from '../lib/errors';
import { createSessionToken, hashSessionToken } from '../lib/password';
import { pageMeta, pageWindow } from '../schemas/catalog.schema';

type Guest = { guestHash: string };
type Viewer = Guest | { id: string; role: string };

const nextStatuses: Partial<Record<OrderStatus, OrderStatus>> = {
  CONFIRMED: 'PAID_AWAITING_PROCESSING',
  AWAITING_PAYMENT: 'PAID_AWAITING_PROCESSING',
  PAID_AWAITING_PROCESSING: 'PROCESSING',
  PROCESSING: 'SHIPPED',
  SHIPPED: 'DELIVERED',
};

function canAccess(order: { userId: string | null; guestHash: string | null }, viewer: Viewer) {
  if ('guestHash' in viewer) return order.userId === null && order.guestHash === viewer.guestHash;
  return viewer.role === 'ADMIN' || order.userId === viewer.id;
}

import { variantsSchema } from '../schemas/admin.schema';

type RequestedItem = { selection?: [string, string][]; productId: string; quantity: number };

type AddressInput = {
  recipientName: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};

const orderInclude = {
  items: { orderBy: { productNameSnapshot: 'asc' as const } },
} satisfies Prisma.OrderInclude;

function mergeItems(items: RequestedItem[]): RequestedItem[] {
  const merged = new Map<string, RequestedItem>();
  for (const item of items) {
    const key = JSON.stringify([item.productId, item.selection ?? []]);
    merged.set(key, { ...item, quantity: (merged.get(key)?.quantity ?? 0) + item.quantity });
  }
  return [...merged.values()];
}

function selectedProduct(product: Product, item: RequestedItem) {
  const groups = variantsSchema.parse(product.variants ?? []);
  const choices = item.selection ?? [];
  if (choices.length !== groups.length) return null;
  const labels: string[] = [];
  let imageUrl: string | null = null;
  for (const [index, group] of groups.entries()) {
    const [name, value] = choices[index];
    const option = group.options.find(o => o.name === value);
    if (name !== group.name || !option) return null;
    labels.push(name + ': ' + option.name);
    imageUrl ??= option.imageUrl;
  }
  return { name: product.name + (labels.length ? ' — ' + labels.join(' · ') : ''), imageUrl };
}

function priceOf(product: Product): number {
  return effectivePriceCents(product.priceCents, product.salePriceCents);
}

function lineOf(product: Product | null, requested: RequestedItem) {
  if (!product || product.status !== 'ACTIVE') {
    return {
      productId: requested.productId,
      slug: product?.slug ?? '',
      name: product?.name ?? 'Produto indisponível',
      imageUrl: null as string | null,
      quantity: requested.quantity,
      unitPriceCents: 0,
      lineTotalCents: 0,
      availableQuantity: 0,
      purchasable: false,
      message: 'Este produto não está disponível.',
    };
  }
  const unitPriceCents = priceOf(product);
  const purchasable = product.stockQuantity >= requested.quantity;
  return {
    productId: product.id,
    slug: product.slug,
    name: product.name,
    imageUrl: null as string | null,
    quantity: requested.quantity,
    unitPriceCents,
    lineTotalCents: purchasable ? unitPriceCents * requested.quantity : 0,
    availableQuantity: product.stockQuantity,
    purchasable,
    message: purchasable ? '' : `Só tem ${product.stockQuantity} disponível no estoque.`,
  };
}

function toOrder(order: Prisma.OrderGetPayload<{ include: typeof orderInclude }>) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    address: order.shippingAddressSnapshot,
    subtotalCents: order.subtotalCents,
    shippingCostCents: order.shippingCostCents,
    discountAmountCents: order.discountAmountCents,
    totalCents: order.totalCents,
    paymentMethod: order.paymentMethod,
    creditInstallments: order.creditInstallments,
    creditInterestCents: order.creditInterestCents,
    orderStatus: order.orderStatus,
    reservationExpiresAt: order.reservationExpiresAt,
    reservationExpiredAt: order.reservationExpiredAt,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.productNameSnapshot,
      imageUrl: item.variantImageUrl,
      sku: item.skuSnapshot,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      lineTotalCents: item.lineTotalCents,
    })),
  };
}

async function coversOf(productIds: string[]) {
  if (productIds.length === 0) return new Map<string, string | null>();
  const images = await prisma.productImage.findMany({
    where: { productId: { in: productIds } },
    orderBy: { sortOrder: 'asc' },
  });
  const covers = new Map<string, string | null>();
  for (const image of images) {
    if (!covers.has(image.productId)) covers.set(image.productId, image.imageUrl);
  }
  return covers;
}

function categorySlugOf(product: { categories: { isPrimary: boolean; category: { slug: string } }[] } | undefined) {
  if (!product) return '';
  const link = product.categories.find((item) => item.isPrimary) ?? product.categories[0];
  return link?.category.slug ?? '';
}

type StoredOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

async function visualsOf(productIds: Array<string | null>) {
  const ids = [...new Set(productIds.filter((id): id is string => Boolean(id)))];
  const visuals = new Map<string, { imageUrl: string | null; slug: string; categorySlug: string }>();
  if (ids.length === 0) return visuals;
  const [covers, products] = await Promise.all([
    coversOf(ids),
    prisma.product.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        slug: true,
        categories: { select: { isPrimary: true, category: { select: { slug: true } } } },
      },
    }),
  ]);
  for (const id of ids) {
    const product = products.find((item) => item.id === id);
    visuals.set(id, {
      imageUrl: covers.get(id) ?? null,
      slug: product?.slug ?? '',
      categorySlug: categorySlugOf(product),
    });
  }
  return visuals;
}

function attachVisuals(
  order: ReturnType<typeof toOrder>,
  visuals: Awaited<ReturnType<typeof visualsOf>>,
) {
  return {
    ...order,
    items: order.items.map((item) => {
      const visual = item.productId ? visuals.get(item.productId) : undefined;
      return {
        ...item,
        slug: visual?.slug ?? '',
        categorySlug: visual?.categorySlug ?? '',
        imageUrl: item.imageUrl ?? visual?.imageUrl ?? null,
      };
    }),
  };
}

async function present(order: StoredOrder) {
  const base = toOrder(order);
  return attachVisuals(base, await visualsOf(base.items.map((item) => item.productId)));
}

async function presentMany(orders: StoredOrder[]) {
  const visuals = await visualsOf(orders.flatMap((order) => order.items.map((item) => item.productId)));
  return orders.map((order) => attachVisuals(toOrder(order), visuals));
}

async function returnStock(tx: Prisma.TransactionClient, orderId: string) {
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { productId: 'asc' } });
  for (const item of items) {
    if (!item.productId) continue;
    const product = await tx.product.update({
      where: { id: item.productId },
      data: { stockQuantity: { increment: 0 } },
    });
    const stock = variantStockOf(product.variantStock);
    const entry = stock?.find(row => variantKey(row.selection) === item.variantStockKey);
    if (entry) entry.quantity += item.quantity;
    await tx.product.update({
      where: { id: product.id },
      data: stock && !entry
        ? { unallocatedStock: { increment: item.quantity } }
        : { stockQuantity: { increment: item.quantity }, ...(stock ? { variantStock: stock } : {}) },
    });
  }
}

export async function expireOrderReservations(now = new Date()) {
  const where = { orderStatus: 'AWAITING_PAYMENT' as const, paymentStatus: 'PENDING' as const, reservationExpiresAt: { lte: now } };
  const due = await prisma.order.findMany({
    where, select: { id: true }, orderBy: { reservationExpiresAt: 'asc' }, take: 100,
  });
  for (const { id } of due) {
    await prisma.$transaction(async tx => {
      const updated = await tx.order.updateMany({
        where: { id, ...where },
        data: { orderStatus: 'CANCELLED', paymentStatus: 'CANCELLED', reservationExpiredAt: now },
      });
      if (updated.count) await returnStock(tx, id);
    });
  }
}

export const orderService = {
  async quote(items: RequestedItem[]) {
    const requested = mergeItems(items);
    const products = await prisma.product.findMany({
      where: { id: { in: requested.map((item) => item.productId) } },
      include: { categories: { include: { category: { select: { slug: true } } } } },
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    const lines = requested.map(item => {
      const product = byId.get(item.productId);
      const stock = product && variantStockOf(product.variantStock);
      const key = variantKey(item.selection ?? []);
      const others = requested.reduce((n, row) =>
        row !== item && row.productId === item.productId && (!stock || variantKey(row.selection ?? []) === key) ? n + row.quantity : n, 0);
      const available = stock ? stock.find(entry => variantKey(entry.selection) === key)?.quantity ?? 0 : product?.stockQuantity ?? 0;
      const line = lineOf(product ? { ...product, stockQuantity: Math.max(0, available - others) } : null, item);
      const selected = product && selectedProduct(product, item);
      const lineId = item.selection?.length ? JSON.stringify([item.productId, item.selection]) : item.productId;
      if (product && !selected) return { ...line, lineId, purchasable: false, lineTotalCents: 0, message: 'Opções alteradas. Remova e escolha novamente no produto.' };
      return { ...line, ...selected, lineId };
    });
    const covers = await coversOf(lines.map((line) => line.productId));
    const withCovers = lines.map((line) => ({
      ...line,
      imageUrl: line.imageUrl ?? covers.get(line.productId) ?? null,
      categorySlug: categorySlugOf(byId.get(line.productId)),
    }));
    const subtotalCents = withCovers.reduce((sum, line) => sum + line.lineTotalCents, 0);
    const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    const threshold = settings?.freeShippingThresholdCents ?? 0;
    const shipping = shippingFor(subtotalCents, settings, withCovers.filter(line => line.purchasable).map(line => ({
      details: byId.get(line.productId)?.catalogDetails,
      quantity: line.quantity,
    })));

    return {
      lines: withCovers,
      subtotalCents,
      ...shipping,
      freeShippingThresholdCents: threshold,
      totalCents: subtotalCents + shipping.shippingCostCents,
      ready: withCovers.every((line) => line.purchasable),
    };
  },

  async place(
    user: Guest | { id: string; email: string },
    input: { items: RequestedItem[]; phone: string; address: AddressInput; paymentMethod: string; creditInstallments?: number; expectedCreditTotalCents?: number; expectedTotalCents?: number },
  ) {
    const requested = mergeItems(input.items);
    const preview = await this.quote(requested);
    if (!preview.ready) {
      throw new AppError(422, 'Revise o carrinho. Algum item não tem estoque suficiente.', 'STOCK_UNAVAILABLE');
    }

    const snapshot = {
      ...input.address,
      postalCode: input.address.postalCode.replace('-', ''),
      phone: input.phone,
    };

    const order = await prisma.$transaction(async (tx) => {
      const priced: { variantImageUrl: string | null; variantStockKey: string | null; product: Product; quantity: number; unitPriceCents: number }[] = [];
      for (const item of [...requested].sort((a, b) => a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0)) {
        const reserved = await tx.product.updateMany({
          where: { id: item.productId, status: 'ACTIVE', stockQuantity: { gte: item.quantity } },
          data: { stockQuantity: { decrement: item.quantity } },
        });
        if (reserved.count !== 1) {
          throw new AppError(422, 'O estoque mudou. Atualize o carrinho e tente de novo.', 'STOCK_CHANGED');
        }
        const product = await tx.product.findUniqueOrThrow({ where: { id: item.productId } });
        const selected = selectedProduct(product, item);
        if (!selected) throw new AppError(422, 'Escolha as opções do produto novamente.', 'INVALID_VARIANT');
        const key = item.selection?.length ? variantKey(item.selection) : null;
        const stock = variantStockOf(product.variantStock);
        if (stock) {
          const entry = stock.find(row => variantKey(row.selection) === key);
          if (!entry || entry.quantity < item.quantity) {
            throw new AppError(422, 'O estoque desta variação mudou. Atualize o carrinho e tente de novo.', 'STOCK_CHANGED');
          }
          entry.quantity -= item.quantity;
          await tx.product.update({ where: { id: product.id }, data: { variantStock: stock } });
        }
        priced.push({ variantImageUrl: selected.imageUrl, variantStockKey: key, product: { ...product, name: selected.name }, quantity: item.quantity, unitPriceCents: priceOf(product) });
      }

      const subtotalCents = priced.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
      const settings = await tx.storeSettings.findUnique({ where: { id: 'default' } });
      const shipping = shippingFor(subtotalCents, settings, priced.map(line => ({ details: line.product.catalogDetails, quantity: line.quantity })));
      const creditInstallments = input.paymentMethod === 'credit' ? input.creditInstallments ?? 1 : null;
      if (creditInstallments !== null && creditInstallments > (settings?.creditMaxInstallments ?? 3)) {
        throw new AppError(422, 'A quantidade de parcelas mudou. Escolha uma opção disponível.', 'CREDIT_TERMS_CHANGED');
      }
      const baseTotalCents = subtotalCents + shipping.shippingCostCents;
      const creditInterestCents = creditInstallments !== null && creditInstallments > 1
        ? Math.round(baseTotalCents * (settings?.creditInterestBps ?? 0) / 10_000) : 0;
      const totalCents = baseTotalCents + creditInterestCents;
      if (input.expectedTotalCents !== undefined && input.expectedTotalCents !== totalCents) {
        throw new AppError(409, 'O valor do pedido mudou. Confira o resumo antes de confirmar.', 'ORDER_TOTAL_CHANGED');
      }
      if (input.expectedCreditTotalCents !== undefined && input.expectedCreditTotalCents !== totalCents) {
        throw new AppError(409, 'O valor do pedido mudou. Confira o resumo antes de confirmar.', 'CREDIT_TOTAL_CHANGED');
      }
      const orderNumber = `YB-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;

      const created = await tx.order.create({
        data: {
          orderNumber,
          ...('guestHash' in user ? { guestHash: user.guestHash } : { userId: user.id }),
          customerName: snapshot.recipientName,
          customerEmail: 'email' in user ? user.email : '',
          customerPhone: input.phone,
          shippingAddressSnapshot: snapshot,
          subtotalCents,
          shippingCostCents: shipping.shippingCostCents,
          discountAmountCents: 0,
          totalCents,
          paymentMethod: input.paymentMethod,
          creditInstallments,
          creditInterestCents,
          orderStatus: 'AWAITING_PAYMENT',
          reservationExpiresAt: new Date(Date.now() + env.ORDER_RESERVATION_MINUTES * 60_000),
          items: {
            create: priced.map((line) => ({
              productId: line.product.id,
              productNameSnapshot: line.product.name,
              variantImageUrl: line.variantImageUrl,
              variantStockKey: line.variantStockKey,
              skuSnapshot: line.product.sku,
              unitPriceCents: line.unitPriceCents,
              quantity: line.quantity,
              lineTotalCents: line.unitPriceCents * line.quantity,
            })),
          },
        },
        include: orderInclude,
      });

      if ('id' in user) await tx.address.create({
        data: {
          userId: user.id,
          recipientName: snapshot.recipientName,
          postalCode: snapshot.postalCode,
          street: snapshot.street,
          number: snapshot.number,
          complement: snapshot.complement,
          neighborhood: snapshot.neighborhood,
          city: snapshot.city,
          state: snapshot.state,
        },
      });

      return created;
    });

    return present(order);
  },

  async listMine(viewer: Viewer) {
    const orders = await prisma.order.findMany({
      where: 'guestHash' in viewer ? { guestHash: viewer.guestHash } : { userId: viewer.id },
      orderBy: { createdAt: 'desc' },
      include: orderInclude,
      take: 30,
    });
    return presentMany(orders);
  },

  async getForUser(id: string, user: Viewer) {
    const order = await prisma.order.findUnique({ where: { id }, include: orderInclude });
    if (!order || !canAccess(order, user)) {
      throw new AppError(404, 'Pedido não encontrado.', 'ORDER_NOT_FOUND');
    }
    return present(order);
  },

  async createTrackingLink(id: string, guest: Guest) {
    const { token, tokenHash } = createSessionToken();
    const updated = await prisma.order.updateMany({
      where: { id, userId: null, guestHash: guest.guestHash },
      data: { trackingTokenHash: tokenHash },
    });
    if (updated.count !== 1) throw new AppError(404, 'Pedido não encontrado.', 'ORDER_NOT_FOUND');
    return { token };
  },

  async track(id: string, token: string) {
    const order = await prisma.order.findFirst({
      where: { id, userId: null, trackingTokenHash: hashSessionToken(token) },
      select: { orderNumber: true, orderStatus: true, createdAt: true, reservationExpiresAt: true, reservationExpiredAt: true },
    });
    if (!order) throw new AppError(404, 'Link de acompanhamento inválido.', 'ORDER_NOT_FOUND');
    return order;
  },

  async advance(id: string, from: OrderStatus) {
    const next = nextStatuses[from];
    if (!next) throw new AppError(409, 'O pedido não pode avançar a partir desta situação.', 'ORDER_CHANGED');
    const confirmingPayment = next === 'PAID_AWAITING_PROCESSING';
    const result = await prisma.order.updateMany({
      where: { id, orderStatus: from, ...(confirmingPayment ? {
        OR: [{ reservationExpiresAt: null }, { reservationExpiresAt: { gt: new Date() } }],
      } : {}) },
      data: { orderStatus: next, ...(confirmingPayment ? { paymentStatus: 'PAID', reservationExpiresAt: null } : {}) },
    });
    if (result.count !== 1) throw new AppError(409, 'A situação do pedido mudou ou a reserva expirou. Atualize a lista.', 'ORDER_CHANGED');
  },

  async listAdmin(query: { page: number; pageSize: number; q?: string; status: string; startDate?: string; endDate?: string; expiring?: 'true' }) {
    const window = pageWindow(query.page, query.pageSize);
    const start = query.startDate ? DateTime.fromISO(query.startDate, { zone: env.STORE_TIMEZONE }).startOf('day') : null;
    const end = query.endDate ? DateTime.fromISO(query.endDate, { zone: env.STORE_TIMEZONE }).plus({ days: 1 }).startOf('day') : null;
    if (start && !start.isValid || end && !end.isValid) throw new AppError(400, 'Informe datas válidas.', 'INVALID_ORDER_DATES');
    if (start && end && start.toMillis() > end.minus({ days: 1 }).toMillis()) throw new AppError(400, 'A data final precisa ser igual ou posterior à inicial.', 'INVALID_ORDER_DATES');
    const where: Prisma.OrderWhereInput = {
      ...(query.status !== 'ALL' ? {
        orderStatus: query.status === 'AWAITING_PAYMENT' ? { in: unpaidStatuses } : query.status as OrderStatus,
      } : {}),
      ...(query.expiring ? expiringReservations(new Date()) : {}),
      ...(start || end ? { createdAt: { ...(start ? { gte: start.toUTC().toJSDate() } : {}), ...(end ? { lt: end.toUTC().toJSDate() } : {}) } } : {}),
      ...(query.q ? {
        OR: [
          { orderNumber: { contains: query.q } },
          { customerEmail: { contains: query.q } },
          { customerName: { contains: query.q } },
          { customerPhone: { contains: query.q } },
          ],
      } : {}),
    };
    const [orders, total] = await prisma.$transaction([
      prisma.order.findMany({
        where,
        orderBy: query.expiring ? [{ reservationExpiresAt: 'asc' }, { id: 'asc' }] : { createdAt: 'desc' },
        skip: window.skip,
        take: window.take,
        include: orderInclude,
      }),
      prisma.order.count({ where }),
    ]);
    return { data: await presentMany(orders), meta: pageMeta(query.page, query.pageSize, total) };
  },

  async cancel(id: string, actor: Viewer) {
    const existing = await prisma.order.findUnique({ where: { id } });
    if (!existing || !canAccess(existing, actor)) throw new AppError(404, 'Pedido não encontrado.', 'ORDER_NOT_FOUND');
    if (existing.orderStatus === 'CANCELLED') {
      throw new AppError(409, 'Este pedido já está cancelado.', 'ORDER_CANCELLED');
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Apenas uma transação pode assumir o cancelamento e devolver o estoque.
      const claimed = await tx.order.updateMany({
        where: { id, orderStatus: 'role' in actor && actor.role === 'ADMIN' ? { not: 'CANCELLED' } : { in: unpaidStatuses } },
        data: { orderStatus: 'CANCELLED' },
      });
      if (claimed.count !== 1) {
        throw new AppError(409, 'O pedido já foi cancelado ou o pagamento já foi registrado.', 'ORDER_CHANGED');
      }
      await returnStock(tx, id);
      return tx.order.update({
        where: { id },
        data: { orderStatus: 'CANCELLED' },
        include: orderInclude,
      });
    });
    return present(updated);
  },
};
