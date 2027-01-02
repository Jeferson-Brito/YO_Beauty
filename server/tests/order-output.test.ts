import { describe, expect, it } from 'vitest';
import { orderWhatsappText } from '../../client/src/utils/order-whatsapp';
import { writeReceipt } from '../../client/src/utils/print-order';

describe('forma escolhida nos comprovantes', () => {
  it.each([
    ['pix', 'PIX', undefined], ['cash', 'Dinheiro', undefined], ['credit', 'Crédito', undefined],
    ['credit', 'Crédito em 3x com juros', 3], ['debit', 'Débito', undefined],
  ] as const)('mantém %s no WhatsApp e na impressão sem exigir confirmação de pagamento', (paymentMethod, label, creditInstallments) => {
    const order = {
      orderNumber: 'TESTE-001', customerName: 'Cliente teste', customerEmail: 'teste@example.local', customerPhone: '',
      createdAt: '2026-11-07T12:00:00.000Z', address: {}, orderStatus: 'AWAITING_PAYMENT', paymentMethod, creditInstallments,
      subtotalCents: 1000, shippingCostCents: 0,
      creditInterestCents: creditInstallments === 3 ? 50 : 0, totalCents: creditInstallments === 3 ? 1050 : 1000,
      items: [{ id: 'item', name: 'Produto teste', sku: 'YB-TESTE', quantity: 1, unitPriceCents: 1000, lineTotalCents: 1000 }],
    };
    const text = orderWhatsappText(order);
    let html = '';
    writeReceipt({ open() {}, write(value: string) { html = value; }, close() {} } as unknown as Document, order);
    expect(text).toContain(`Forma escolhida: ${label}`);
    expect(text).toContain('Pedido recebido');
    expect(text).toContain('Produto teste · Código: YB-TESTE');
    if (creditInstallments === 3) {
      expect(text).toContain('Parcelas: 3x de R$');
      expect(text).toContain('3,50');
      expect(text).toContain('10,50');
      expect(html).toContain('Parcelas');
    }
    expect(html).toContain(`<strong>${label}</strong>`);
    expect(html).toContain('Aguardando pagamento');
  });
});
