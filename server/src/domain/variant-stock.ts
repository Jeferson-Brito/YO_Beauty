import { Prisma } from '@prisma/client';
import { AppError } from '../lib/errors';
import { variantsSchema } from '../schemas/admin.schema';
import type { z } from 'zod';

export type VariantSelection = [string, string][];
export type VariantStockEntry = { selection: VariantSelection; quantity: number };
type Variants = z.infer<typeof variantsSchema>;

export function variantKey(selection: VariantSelection) {
  return JSON.stringify([...selection].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

export function variantStockOf(value: Prisma.JsonValue): VariantStockEntry[] | null {
  return Array.isArray(value) ? value as VariantStockEntry[] : null;
}

export function productStockData(
  stock: VariantStockEntry[] | null | undefined,
  variants: Prisma.InputJsonValue | Prisma.JsonValue | undefined,
  quantity: number,
) {
  if (!stock) return { stockQuantity: quantity, variantStock: Prisma.DbNull };
  const groups: Variants = variantsSchema.parse(variants ?? []);
  const count = groups.reduce((total, group) => total * group.options.length, groups.length ? 1 : 0);
  const quantityTotal = stock.reduce((total, entry) => total + entry.quantity, 0);
  const valid = count === stock.length && count > 0 && new Set(stock.map(entry => variantKey(entry.selection))).size === count &&
    stock.every(entry => entry.selection.length === groups.length && groups.every(group =>
      entry.selection.some(([name, value]) => name === group.name && group.options.some(option => option.name === value)),
    ));
  if (!valid || quantityTotal > 1_000_000) {
    throw new AppError(422, 'Informe um saldo para cada combinação de variações. O total deve ser de até 1.000.000 unidades.', 'INVALID_VARIANT_STOCK');
  }
  return { stockQuantity: quantityTotal, variantStock: stock };
}
