import type { Request } from 'express';
import { env } from '../config/env';
import { hashSessionToken } from './password';

export const guestOrderCookie = env.NODE_ENV === 'production' ? '__Host-yb_orders' : 'yb_orders';

export function guestOrderToken(req: Request): string | undefined {
  const value = req.cookies?.[guestOrderCookie];
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
}

export function guestOrderOwner(token: string) {
  return { guestHash: hashSessionToken(token) };
}

export function guestOrderViewer(req: Request) {
  const token = guestOrderToken(req);
  return token ? guestOrderOwner(token) : undefined;
}
