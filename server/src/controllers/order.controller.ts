import { randomBytes } from 'node:crypto';
import { guestOrderCookie, guestOrderToken, guestOrderOwner } from '../lib/guest-orders';
import { env } from '../config/env';
import type { Request, Response } from 'express';
import { asyncHandler } from '../lib/async-handler';
import { AppError } from '../lib/errors';
import { checkoutSchema, orderAdvanceSchema, orderListSchema, orderTrackingSchema, quoteSchema } from '../schemas/order.schema';
import { idSchema } from '../schemas/admin.schema';
import { orderService } from '../services/order.service';

const secure = env.NODE_ENV === 'production';
function viewer(req: Request) {
  if (req.user) return req.user;
  const token = guestOrderToken(req);
  if (!token) throw new AppError(401, 'Histórico indisponível neste navegador.', 'UNAUTHENTICATED');
  return guestOrderOwner(token);
}

function actor(req: Request) {
  if (!req.user) throw new AppError(401, 'Autenticação necessária.', 'UNAUTHENTICATED');
  return req.user;
}

export const quoteCart = asyncHandler(async (req: Request, res: Response) => {
  const body = quoteSchema.parse(req.body);
  res.json({ data: await orderService.quote(body.items) });
});

export const placeOrder = asyncHandler(async (req: Request, res: Response) => {
  const body = checkoutSchema.parse(req.body);
  const token = guestOrderToken(req) ?? randomBytes(32).toString('hex');
  const order = await orderService.place(req.user ?? guestOrderOwner(token), body);
  if (!req.user) {
    res.cookie(guestOrderCookie, token, {
      httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 365 * 86400000,
    });
  }
  res.status(201).json({ data: order });
});

export const listMyOrders = asyncHandler(async (req: Request, res: Response) => {
  res.json({ data: !req.user && !guestOrderToken(req) ? [] : await orderService.listMine(viewer(req)) });
});

export const getMyOrder = asyncHandler(async (req: Request, res: Response) => {
  const params = idSchema.parse(req.params);
  res.json({ data: await orderService.getForUser(params.id, viewer(req)) });
});

export const createOrderTrackingLink = asyncHandler(async (req: Request, res: Response) => {
  const { id } = idSchema.parse(req.params);
  const token = guestOrderToken(req);
  if (!token) throw new AppError(404, 'Pedido não encontrado.', 'ORDER_NOT_FOUND');
  res.json({ data: await orderService.createTrackingLink(id, guestOrderOwner(token)) });
});

export const trackOrder = asyncHandler(async (req: Request, res: Response) => {
  const { id } = idSchema.parse(req.params);
  const { token } = orderTrackingSchema.parse(req.body);
  res.json({ data: await orderService.track(id, token) });
});

export const advanceAdminOrder = asyncHandler(async (req: Request, res: Response) => {
  const { id } = idSchema.parse(req.params);
  const { from } = orderAdvanceSchema.parse(req.body);
  await orderService.advance(id, from);
  res.json({ data: { id } });
});

export const listAdminOrders = asyncHandler(async (req: Request, res: Response) => {
  res.json(await orderService.listAdmin(orderListSchema.parse(req.query)));
});

export const getAdminOrder = asyncHandler(async (req: Request, res: Response) => {
  const params = idSchema.parse(req.params);
  res.json({ data: await orderService.getForUser(params.id, actor(req)) });
});

export const cancelAdminOrder = asyncHandler(async (req: Request, res: Response) => {
  const params = idSchema.parse(req.params);
  res.json({ data: await orderService.cancel(params.id, actor(req)) });
});

export const cancelMyOrder = asyncHandler(async (req: Request, res: Response) => {
  const params = idSchema.parse(req.params);
  res.json({ data: await orderService.cancel(params.id, viewer(req)) });
});
