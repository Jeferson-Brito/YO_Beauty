import { createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env';
import type { Request, Response } from 'express';
import { asyncHandler } from '../lib/async-handler';
import { AppError } from '../lib/errors';
import { checkoutSchema, orderListSchema, quoteSchema } from '../schemas/order.schema';
import { idSchema } from '../schemas/admin.schema';
import { orderService } from '../services/order.service';

const secure = env.NODE_ENV === 'production';
const historyCookie = secure ? '__Host-yb_orders' : 'yb_orders';

function guestToken(req: Request): string | undefined {
  const value = req.cookies?.[historyCookie];
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
}

function guest(token: string) {
  return { guestHash: createHash('sha256').update(token).digest('hex') };
}

function viewer(req: Request) {
  if (req.user) return req.user;
  const token = guestToken(req);
  if (!token) throw new AppError(401, 'Histórico indisponível neste navegador.', 'UNAUTHENTICATED');
  return guest(token);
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
  const token = guestToken(req) ?? randomBytes(32).toString('hex');
  const order = await orderService.place(req.user ?? guest(token), body);
  if (!req.user) {
    res.cookie(historyCookie, token, {
      httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 365 * 86400000,
    });
  }
  res.status(201).json({ data: order });
});

export const listMyOrders = asyncHandler(async (req: Request, res: Response) => {
  res.json({ data: !req.user && !guestToken(req) ? [] : await orderService.listMine(viewer(req)) });
});

export const getMyOrder = asyncHandler(async (req: Request, res: Response) => {
  const params = idSchema.parse(req.params);
  res.json({ data: await orderService.getForUser(params.id, viewer(req)) });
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
