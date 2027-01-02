import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { createInitialAdmin } from '../src/services/admin-account.service';
import { expireOrderReservations, orderService } from '../src/services/order.service';

const address = {
  recipientName: 'Cliente Pedido',
  postalCode: '50030-230',
  street: 'Rua da Aurora',
  number: '100',
  complement: 'Apto 2',
  neighborhood: 'Boa Vista',
  city: 'Recife',
  state: 'pe',
};

describe('carrinho e venda confirmada', () => {
  const buyer = request.agent(app);
  const other = request.agent(app);
  const admin = request.agent(app);

  it('reserva a última unidade de uma combinação e devolve apenas a reserva vencida', async () => {
    const cherry: [string, string][] = [['Cor', 'Cereja'], ['Tamanho', 'Mini']];
    const nude: [string, string][] = [['Cor', 'Nude'], ['Tamanho', 'Mini']];
    const product = await prisma.product.create({ data: {
      slug: 'teste-reserva-por-variacao', sku: 'TESTE-RESERVA-VARIACAO', name: 'Batom teste',
      description: 'Teste de reserva', priceCents: 2000, effectivePriceCents: 2000, stockQuantity: 2,
      variants: [
        { name: 'Cor', options: [{ name: 'Cereja', imageUrl: null }, { name: 'Nude', imageUrl: null }] },
        { name: 'Tamanho', options: [{ name: 'Mini', imageUrl: null }] },
      ],
      variantStock: [{ selection: cherry, quantity: 1 }, { selection: nude, quantity: 1 }],
    } });
    const place = (selection: [string, string][]) => request.agent(app).post('/api/orders').send({
      items: [{ productId: product.id, selection, quantity: 1 }],
      phone: '81999990000', paymentMethod: 'pix', address,
    });
    try {
      const results = await Promise.all([place(cherry), place(cherry), place(nude)]);
      expect(results.slice(0, 2).map(result => result.status).sort()).toEqual([201, 422]);
      expect(results[2].status).toBe(201);
      const cherryOrder = results.slice(0, 2).find(result => result.status === 201)!.body.data;
      const nudeOrder = results[2].body.data;
      expect(cherryOrder.reservationExpiresAt).toBeTruthy();
      expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stockQuantity).toBe(0);
      await orderService.advance(nudeOrder.id, 'AWAITING_PAYMENT');
      await prisma.order.update({ where: { id: cherryOrder.id }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
      await expect(orderService.advance(cherryOrder.id, 'AWAITING_PAYMENT')).rejects.toMatchObject({ statusCode: 409 });
      await Promise.all([expireOrderReservations(), expireOrderReservations()]);
      const updated = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
      expect(updated.stockQuantity).toBe(1);
      expect(updated.variantStock).toEqual([{ selection: cherry, quantity: 1 }, { selection: nude, quantity: 0 }]);
      expect(await prisma.order.findUnique({ where: { id: cherryOrder.id } })).toMatchObject({
        orderStatus: 'CANCELLED', reservationExpiredAt: expect.any(Date),
      });
      expect(await prisma.order.findUnique({ where: { id: nudeOrder.id } })).toMatchObject({
        orderStatus: 'PAID_AWAITING_PROCESSING', reservationExpiresAt: null, reservationExpiredAt: null,
      });
    } finally {
      await prisma.order.deleteMany({ where: { items: { some: { productId: product.id } } } });
      await prisma.product.delete({ where: { id: product.id } });
    }
  });

  afterAll(async () => {
    await prisma.order.deleteMany({
      where: { customerEmail: { in: ['pedido.teste@yobeauty.local', 'outro.pedido@yobeauty.local'] } },
    });
    await prisma.product.update({ where: { slug: 'gloss-labial-brilho-intenso' }, data: { stockQuantity: 40 } });
    await prisma.user.deleteMany({
      where: { email: { in: ['pedido.teste@yobeauty.local', 'outro.pedido@yobeauty.local', 'pedido.admin@yobeauty.local'] } },
    });
  });

  it('isola o histórico e o cancelamento por navegador sem criar uma conta', async () => {
    const first = request.agent(app);
    const second = request.agent(app);
    const gloss = await prisma.product.findUniqueOrThrow({ where: { slug: 'gloss-labial-brilho-intenso' } });
    const body = { items: [{ productId: gloss.id, quantity: 1 }], phone: '81999990000', paymentMethod: 'pix', address };
    const ids: string[] = [];
    try {
      for (const browser of [first, first, second]) {
        const result = await browser.post('/api/orders').send(body).expect(201);
        expect(result.body.data.guestHash).toBeUndefined();
        ids.push(result.body.data.id);
      }
      const path = '/api/orders/' + ids[0];
      await first.get(path).expect(200);
      await second.get(path).expect(404);
      await second.post(path + '/tracking-link').expect(404);
      const link = await first.post(path + '/tracking-link').expect(200);
      const tracked = await request(app).post(path + '/track').send({ token: link.body.data.token }).expect(200);
      expect(Object.keys(tracked.body.data).sort()).toEqual([
        'createdAt', 'orderNumber', 'orderStatus', 'reservationExpiredAt', 'reservationExpiresAt',
      ]);
      await second.post('/api/orders/' + ids[2] + '/track').send({ token: link.body.data.token }).expect(404);
      await second.post(path + '/cancel').expect(404);
      await request(app).get(path).expect(401);
      expect((await request(app).get('/api/orders')).body.data).toEqual([]);
      const mine = await first.get('/api/orders').expect(200);
      expect(mine.body.data.map((order: { id: string }) => order.id).sort()).toEqual(ids.slice(0, 2).sort());
      await first.post(path + '/cancel').expect(200);
      await first.post(path + '/cancel').expect(409);
    } finally {
      await prisma.order.deleteMany({ where: { id: { in: ids } } });
      await prisma.product.update({ where: { id: gloss.id }, data: { stockQuantity: gloss.stockQuantity } });
    }
  });

  it('calcula frete pelo peso cubado e mantém a cotação ao registrar o pedido', async () => {
    const original = await prisma.storeSettings.findUniqueOrThrow({ where: { id: 'default' } });
    const product = await prisma.product.create({ data: {
      name: 'Produto para cotar frete', slug: 'produto-teste-frete', sku: 'TESTE-FRETE',
      description: 'Teste', priceCents: 2000, effectivePriceCents: 2000, stockQuantity: 2,
      catalogDetails: { weightKg: 0.2, lengthCm: 30, widthCm: 20, heightCm: 10 },
    } });
    const items = [{ productId: product.id, quantity: 2 }];
    try {
      await prisma.storeSettings.update({ where: { id: 'default' }, data: {
        freeShippingThresholdCents: 10000, shippingBaseCents: 500, shippingPerKgCents: 300,
      } });
      const quote = await request(app).post('/api/checkout/quote').send({ items }).expect(200);
      expect(quote.body.data).toMatchObject({ shippingCostCents: 1100, totalCents: 5100, freeShipping: false });
      const body = { items, address, paymentMethod: 'pix', phone: '81999990000' };
      await request.agent(app).post('/api/orders').send({ ...body, expectedTotalCents: 4000 }).expect(409);
      const order = await request.agent(app).post('/api/orders').send({ ...body, expectedTotalCents: 5100 }).expect(201);
      expect(order.body.data).toMatchObject({ shippingCostCents: 1100, totalCents: 5100 });
      await prisma.storeSettings.update({ where: { id: 'default' }, data: { freeShippingThresholdCents: 4000 } });
      const free = await request(app).post('/api/checkout/quote').send({ items }).expect(200);
      expect(free.body.data).toMatchObject({ shippingCostCents: 0, freeShipping: true });
    } finally {
      await prisma.order.deleteMany({ where: { items: { some: { productId: product.id } } } });
      await prisma.product.delete({ where: { id: product.id } });
      await prisma.storeSettings.update({ where: { id: 'default' }, data: {
        freeShippingThresholdCents: original.freeShippingThresholdCents,
        shippingBaseCents: original.shippingBaseCents, shippingPerKgCents: original.shippingPerKgCents,
      } });
    }
  });

  it('cota o preço no servidor e verifica o estoque antes de confirmar', async () => {
    const gloss = await prisma.product.findUniqueOrThrow({ where: { slug: 'gloss-labial-brilho-intenso' } });
    const lotion = await prisma.product.findUniqueOrThrow({ where: { slug: 'locao-corporal-hidratante' } });

    const quoted = await request(app).post('/api/checkout/quote').send({
      items: [{ productId: gloss.id, quantity: 1 }],
    });
    expect(quoted.status).toBe(200);
    expect(quoted.body.data.lines[0].unitPriceCents).toBe(2990);
    expect(quoted.body.data.freeShipping).toBe(false);
    expect(quoted.body.data.totalCents).toBe(2990);

    const free = await request(app).post('/api/checkout/quote').send({
      items: [{ productId: gloss.id, quantity: 7 }],
    });
    expect(free.body.data.subtotalCents).toBe(20930);
    expect(free.body.data.freeShipping).toBe(true);



    const registered = await buyer.post('/api/auth/register').send({
      firstName: 'Cliente',
      lastName: 'Pedido',
      email: 'pedido.teste@yobeauty.local',
      password: 'Cliente123',
      acceptedTerms: true,
    });
    expect(registered.status).toBe(201);
    await other.post('/api/auth/register').send({
      firstName: 'Outro',
      lastName: 'Cliente',
      email: 'outro.pedido@yobeauty.local',
      password: 'Cliente123',
      acceptedTerms: true,
    });

    const tooMany = await buyer.post('/api/orders').send({
      items: [{ productId: gloss.id, quantity: 99 }],
      phone: '81999990000',
      paymentMethod: 'pix',
      address,
    });
    expect(tooMany.status).toBe(422);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: gloss.id } })).stockQuantity).toBe(40);

    const unavailable = await buyer.post('/api/orders').send({
      items: [{ productId: lotion.id, quantity: 1 }],
      phone: '81999990000',
      paymentMethod: 'pix',
      address,
    });
    expect(unavailable.status).toBe(422);

    const payable = {
      items: [
        { productId: gloss.id, quantity: 1 },
        { productId: gloss.id, quantity: 1 },
      ],
      phone: '81999990000',
      paymentMethod: 'credit',
      creditInstallments: 3,
      address,
    };
    await buyer.post('/api/orders').send({ ...payable, creditInstallments: 4 }).expect(422);
    await buyer.post('/api/orders').send({ ...payable, paymentMethod: 'pix' }).expect(422);
    const creditSettings = await prisma.storeSettings.findUniqueOrThrow({
      where: { id: 'default' }, select: { creditMaxInstallments: true, creditInterestBps: true },
    });
    const created = await (async () => {
      await prisma.storeSettings.update({ where: { id: 'default' }, data: { creditMaxInstallments: 12, creditInterestBps: 500 } });
      try {
        await buyer.post('/api/orders').send({ ...payable, creditInstallments: 13 }).expect(422);
        await buyer.post('/api/orders').send({ ...payable, expectedCreditTotalCents: 5980 }).expect(409);
        return await buyer.post('/api/orders').send({ ...payable, creditInstallments: 12, expectedCreditTotalCents: 6279 });
      } finally {
        await prisma.storeSettings.update({ where: { id: 'default' }, data: creditSettings });
      }
    })();
    expect(created.status).toBe(201);
    expect(created.body.data.paymentStatus).toBeUndefined();
    expect(created.body.data.paymentMethod).toBe('credit');
    expect(created.body.data.creditInstallments).toBe(12);
    expect(created.body.data.creditInterestCents).toBe(299);
    expect(created.body.data.orderStatus).toBe('AWAITING_PAYMENT');
    expect(created.body.data.items).toHaveLength(1);
    expect(created.body.data.items[0].quantity).toBe(2);
    expect(created.body.data.items[0].unitPriceCents).toBe(2990);
    expect(created.body.data.items[0].sku).toBe(gloss.sku);
    expect(created.body.data.totalCents).toBe(6279);
    expect(created.body.data.payment).toBeUndefined();
    expect(await prisma.payment.count({ where: { orderId: created.body.data.id } })).toBe(0);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: gloss.id } })).stockQuantity).toBe(38);

    const hidden = await other.get(`/api/orders/${created.body.data.id}`);
    expect(hidden.status).toBe(404);
    expect((await other.post(`/api/orders/${created.body.data.id}/cancel`)).status).toBe(404);
    expect((await request(app).post(`/api/orders/${created.body.data.id}/cancel`)).status).toBe(401);
    const mine = await buyer.get(`/api/orders/${created.body.data.id}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.creditInstallments).toBe(12);
    expect(mine.body.data.address.state).toBe('PE');

    await createInitialAdmin({
      name: 'Pedidos',
      email: 'pedido.admin@yobeauty.local',
      password: 'AdminYo1234',
    });
    await admin.post('/api/auth/login').send({
      email: 'pedido.admin@yobeauty.local',
      password: 'AdminYo1234',
    });
    const cancellations = await Promise.all([
      admin.post(`/api/admin/orders/${created.body.data.id}/cancel`),
      admin.post(`/api/admin/orders/${created.body.data.id}/cancel`),
    ]);
    expect(cancellations.map(result => result.status).sort()).toEqual([200, 409]);
    const cancelled = cancellations.find(result => result.status === 200)!;
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.orderStatus).toBe('CANCELLED');
    expect((await prisma.product.findUniqueOrThrow({ where: { id: gloss.id } })).stockQuantity).toBe(40);

    const forbidden = await buyer.post(`/api/admin/orders/${created.body.data.id}/cancel`);
    expect(forbidden.status).toBe(403);
    const another = await buyer.post('/api/orders').send({ items: [{ productId: gloss.id, quantity: 1 }], phone: '81999990000', paymentMethod: 'cash', address });
    expect(another.body.data.paymentMethod).toBe('cash');
    const mixed = await Promise.all([buyer.post(`/api/orders/${another.body.data.id}/cancel`), admin.post(`/api/admin/orders/${another.body.data.id}/cancel`)]);
    expect(mixed.map(response => response.status).sort()).toEqual([200, 409]);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: gloss.id } })).stockQuantity).toBe(40);
  });
});
