import { z } from 'zod';

const itemSchema = z.object({
  selection: z.array(z.tuple([z.string().max(48), z.string().max(48)])).max(8).optional(),
  productId: z.string().trim().min(1).max(80),
  quantity: z.number().int().min(1),
});

export const quoteSchema = z.object({
  items: z.array(itemSchema).min(1).max(30),
});

const states = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);

export const checkoutSchema = quoteSchema.extend({
  phone: z.string().trim().min(8, 'Informe um telefone para a entrega.').max(20),
  paymentMethod: z.enum(['cash', 'pix', 'credit', 'debit'], {
    errorMap: () => ({ message: 'Escolha a forma de pagamento.' }),
  }),
  creditInstallments: z.number().int().min(1).max(24).optional(),
  expectedTotalCents: z.number().int().nonnegative().optional(),
  expectedCreditTotalCents: z.number().int().nonnegative().optional(),
  address: z.object({
    recipientName: z.string().trim().min(2).max(80),
    postalCode: z.string().trim().regex(/^\d{5}-?\d{3}$/, 'Informe o CEP com 8 números.'),
    street: z.string().trim().min(2).max(120),
    number: z.string().trim().min(1).max(20),
    complement: z.string().trim().max(80).optional().default(''),
    neighborhood: z.string().trim().min(2).max(80),
    city: z.string().trim().min(2).max(80),
    state: z
      .string()
      .trim()
      .length(2)
      .transform((value) => value.toUpperCase())
      .refine((value) => states.has(value), 'Informe a UF.'),
  }),
}).refine(input => input.paymentMethod === 'credit' || (input.creditInstallments === undefined && input.expectedCreditTotalCents === undefined), {
  path: ['creditInstallments'], message: 'Parcelas estão disponíveis apenas no cartão de crédito.',
});

export const orderListSchema = z.object({
  expiring: z.enum(['true']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['ALL', 'CONFIRMED', 'AWAITING_PAYMENT', 'PAID_AWAITING_PROCESSING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']).default('ALL'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  q: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export const orderAdvanceSchema = z.object({
  from: z.enum(['CONFIRMED', 'AWAITING_PAYMENT', 'PAID_AWAITING_PROCESSING', 'PROCESSING', 'SHIPPED']),
});

export const orderTrackingSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) });
