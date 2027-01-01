import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middlewares/auth';
import { asyncHandler } from '../lib/async-handler';
import { AppError } from '../lib/errors';

const lineSchema = z.object({
  id: z.string().min(1).max(1000),
  productId: z.string().min(1).max(80).optional(),
  selection: z.array(z.tuple([z.string().max(48), z.string().max(48)])).max(8).optional(),
  slug: z.string().min(1).max(180),
  name: z.string().min(1).max(1000),
  unitPriceCents: z.number().int().min(0).max(100_000_000),
  imageUrl: z.string().max(400).nullable(),
  quantity: z.number().int().min(1).max(9999),
});
const safeId = z.string().min(1).max(1000);
const cartOperation = z.object({
  id: z.string().uuid(),
  userId: z.string().min(1).max(80),
  operation: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('add'), line: lineSchema }),
    z.object({ kind: z.literal('merge'), lines: z.array(lineSchema).max(100) }),
    z.object({ kind: z.literal('quantity'), lineId: safeId, quantity: z.number().int().min(1).max(9999) }),
    z.object({ kind: z.literal('remove'), lineId: safeId }),
    z.object({ kind: z.literal('clear') }),
  ]),
});
type Line = z.infer<typeof lineSchema>;
type Operation = z.infer<typeof cartOperation>['operation'];

function apply(lines: Line[], operation: Operation) {
  if (operation.kind === 'clear') return [];
  if (operation.kind === 'remove') return lines.filter(line => line.id !== operation.lineId);
  if (operation.kind === 'quantity') {
    return lines.map(line => line.id === operation.lineId ? { ...line, quantity: operation.quantity } : line);
  }
  const merged = new Map(lines.map(line => [line.id, line]));
  for (const item of operation.kind === 'add' ? [operation.line] : operation.lines) {
    const previous = merged.get(item.id);
    merged.set(item.id, { ...item, quantity: Math.min(9999, (previous?.quantity ?? 0) + item.quantity) });
  }
  if (merged.size > 100) throw new AppError(422, 'O carrinho atingiu o limite de produtos.', 'CART_LIMIT');
  return [...merged.values()];
}

export const cartRoutes = Router();
cartRoutes.get('/cart', requireAuth, asyncHandler(async (req, res) => {
  const cart = await prisma.accountCart.findUnique({ where: { userId: req.user!.id } });
  res.json({ data: { lines: cart?.lines ?? [], appliedIds: cart?.appliedIds ?? [] } });
}));
cartRoutes.patch('/cart', requireAuth, asyncHandler(async (req, res) => {
  const { id, operation, userId: accountId } = cartOperation.parse(req.body);
  const userId = req.user!.id;
  if (accountId !== userId) throw new AppError(403, 'A conta do carrinho foi alterada.', 'CART_ACCOUNT_CHANGED');
  for (let attempt = 0; ; attempt++) {
    try {
      const cart = await prisma.$transaction(async tx => {
        const previous = await tx.accountCart.findUnique({ where: { userId } });
        if (previous?.appliedIds.includes(id)) return previous;
        const lines = apply(z.array(lineSchema).parse(previous?.lines ?? []), operation);
        const appliedIds = [...(previous?.appliedIds ?? []).slice(-199), id];
        return tx.accountCart.upsert({
          where: { userId }, create: { userId, lines, appliedIds }, update: { lines, appliedIds },
        });
      }, { isolationLevel: 'Serializable' });
      res.json({ data: { lines: cart.lines, appliedIds: cart.appliedIds } });
      return;
    } catch (error) {
      if (attempt >= 3 || !(error instanceof Prisma.PrismaClientKnownRequestError) || !['P2034', 'P2002'].includes(error.code)) throw error;
    }
  }
}));
