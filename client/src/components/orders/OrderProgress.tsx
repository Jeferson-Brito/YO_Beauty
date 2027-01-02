import { Check } from 'lucide-react';

const stages = ['Recebido', 'Aguardando pagamento', 'Pago', 'Em preparo', 'Enviado', 'Entregue'];
const currentStage: Record<string, number> = {
  CONFIRMED: 0,
  AWAITING_PAYMENT: 1,
  PAID_AWAITING_PROCESSING: 2,
  PROCESSING: 3,
  SHIPPED: 4,
  DELIVERED: 5,
};

export function OrderProgress({ status }: { status: string }) {
  const current = currentStage[status];
  if (current === undefined) return null;
  return (
    <ol aria-label="Etapas do pedido" className="mt-5 grid gap-2 rounded-2xl bg-blush-50 p-3 text-sm sm:grid-cols-2">
      {stages.map((label, index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined}
          className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 ${index === current ? 'bg-blush-100 font-semibold text-magenta-700' : 'text-ink-500'}`}>
          <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full border border-current text-xs">
            {index < current ? <Check size={13} /> : index + 1}
          </span>
          <span>{label}{index < current && <span className="sr-only">, concluído</span>}</span>
        </li>
      ))}
    </ol>
  );
}
