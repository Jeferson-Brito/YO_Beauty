import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { createInitialAdmin } from '../src/services/admin-account.service';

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
    });
    expect(registered.status).toBe(201);
    await other.post('/api/auth/register').send({
      firstName: 'Outro',
      lastName: 'Cliente',
      email: 'outro.pedido@yobeauty.local',
      password: 'Cliente123',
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

    const created = await buyer.post('/api/orders').send({
      items: [
        { productId: gloss.id, quantity: 1 },
        { productId: gloss.id, quantity: 1 },
      ],
      phone: '81999990000',
      paymentMethod: 'pix',
      address,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.paymentStatus).toBeUndefined();
    expect(created.body.data.paymentMethod).toBe('pix');
    expect(created.body.data.orderStatus).toBe('CONFIRMED');
    expect(created.body.data.items).toHaveLength(1);
    expect(created.body.data.items[0].quantity).toBe(2);
    expect(created.body.data.items[0].unitPriceCents).toBe(2990);
    expect(created.body.data.totalCents).toBe(5980);
    expect(created.body.data.payment).toBeUndefined();
    expect(await prisma.payment.count({ where: { orderId: created.body.data.id } })).toBe(0);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: gloss.id } })).stockQuantity).toBe(38);

    const hidden = await other.get(`/api/orders/${created.body.data.id}`);
    expect(hidden.status).toBe(404);
    expect((await other.post(`/api/orders/${created.body.data.id}/cancel`)).status).toBe(404);
    expect((await request(app).post(`/api/orders/${created.body.data.id}/cancel`)).status).toBe(401);
    const mine = await buyer.get(`/api/orders/${created.body.data.id}`);
    expect(mine.status).toBe(200);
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
