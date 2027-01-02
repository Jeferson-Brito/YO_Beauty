type ShippingSettings = {
  freeShippingThresholdCents: number;
  shippingBaseCents: number;
  shippingPerKgCents: number;
};

type Parcel = { details: unknown; quantity: number };

function weights({ details, quantity }: Parcel) {
  if (!details || typeof details !== 'object') return null;
  const { weightKg, lengthCm, widthCm, heightCm } = details as Record<string, unknown>;
  if (typeof weightKg !== 'number' || typeof lengthCm !== 'number' || typeof widthCm !== 'number' || typeof heightCm !== 'number') return null;
  if ([weightKg, lengthCm, widthCm, heightCm].some(value => !Number.isFinite(value) || value <= 0)) return null;
  return { actual: weightKg * quantity, dimensional: lengthCm * widthCm * heightCm * quantity / 6000 };
}

export function shippingFor(subtotalCents: number, settings: ShippingSettings | null, parcels: Parcel[]) {
  const threshold = settings?.freeShippingThresholdCents ?? 0;
  if (threshold > 0 && subtotalCents >= threshold) {
    return { shippingCostCents: 0, freeShipping: true, shippingLabel: 'Frete grátis' };
  }
  if (settings && (settings.shippingBaseCents > 0 || settings.shippingPerKgCents > 0) && parcels.length) {
    const measured = parcels.map(weights);
    if (measured.every(item => item !== null)) {
      const actual = measured.reduce((sum, item) => sum + item.actual, 0);
      const dimensional = measured.reduce((sum, item) => sum + item.dimensional, 0);
      const billableKg = Math.max(1, Math.ceil(Number(Math.max(actual, dimensional).toFixed(6))));
      const shippingCostCents = settings.shippingBaseCents + billableKg * settings.shippingPerKgCents;
      if (shippingCostCents <= 2_147_483_647 - subtotalCents) {
        const amount = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(shippingCostCents / 100);
        return { shippingCostCents, freeShipping: false, shippingLabel: 'Frete: ' + amount };
      }
    }
  }
  return { shippingCostCents: 0, freeShipping: false, shippingLabel: 'Frete ainda não incluído. Ele será informado antes do envio.' };
}
