import { ChevronDown, CreditCard, Package, ShoppingBag, SlidersHorizontal, Truck, CircleHelp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHome } from '../context/ShopContext';
import { whatsappHref } from '../utils/money';
import { enabledPaymentMethods } from '../utils/order-whatsapp';

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
      <path d="M20.5 11.8a8.5 8.5 0 0 1-12.8 7.3l-4.2 1.1 1.1-4.1a8.5 8.5 0 1 1 15.9-4.3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M9.1 7.8c-.2-.4-.5-.4-.8-.2-.9.5-1 1.2-.8 2 .6 2.5 3 4.9 5.6 5.7 1.2.4 2.2-.1 2.5-.9.1-.3.1-.6-.2-.8l-1.7-.9c-.3-.1-.5-.1-.7.2l-.5.6c-1.3-.5-2.6-1.6-3.2-2.8l.5-.6c.1-.2.2-.4.1-.6l-.8-1.7Z" fill="currentColor" />
    </svg>
  );
}

export function ContactPage() {
  const store = useHome().data?.data.store;
  if (!store) return null;

  const whatsapp = whatsappHref(store.whatsappNumber, store.whatsappMessage);
  const payments = enabledPaymentMethods(store.paymentMethods);
  const questions = [
    {
      title: 'Onde acompanho meu pedido?',
      Icon: Package,
      answer: <>Abra <Link to="/pedidos" className="text-link underline">Meus pedidos</Link> para ver o status. Se comprou sem conta, consulte pelo mesmo navegador usado na compra. Você também pode informar o número do pedido ao atendimento.</>,
    },
    {
      title: 'Preciso de conta para comprar?',
      Icon: ShoppingBag,
      answer: <>Você pode finalizar como visitante. Para ter acesso ao histórico em outros dispositivos, entre na sua conta antes de fazer o pedido.</>,
    },
    {
      title: 'Como escolho a cor, o tamanho ou o modelo?',
      Icon: SlidersHorizontal,
      answer: <>Na página do produto, selecione uma opção em cada grupo disponível. Depois escolha a quantidade e adicione o item ao carrinho.</>,
    },
    {
      title: 'Quais formas de pagamento são aceitas?',
      Icon: CreditCard,
      answer: <>{payments.length > 0 && <p>Opções da loja: {payments.map(method => method.label).join(' · ')}.</p>}<p>O site registra seu pedido. Depois, combine o pagamento com a loja pelo WhatsApp.</p></>,
    },
    {
      title: 'Como consulto o frete e o prazo de entrega?',
      Icon: Truck,
      answer: <>{store.freeShippingMessage && <p>{store.freeShippingMessage}</p>}<p>Informe o endereço no checkout. A loja confirma o valor do frete e o prazo pelo WhatsApp antes do envio.</p></>,
    },
    {
      title: 'Como peço uma alteração ou o cancelamento?',
      Icon: CircleHelp,
      answer: <>Clique em Fale conosco e informe o número do pedido e o que deseja alterar ou cancelar. A loja vai confirmar as opções disponíveis de acordo com o andamento do pedido.</>,
    },
  ];

  return (
    <main className="store-wrap max-w-3xl py-8 sm:py-12">
      <h1 className="type-title">Como podemos ajudar?</h1>
      <section aria-labelledby="contact-topics" className="mt-6 overflow-hidden rounded-3xl border border-blush-200 bg-white">
        <h2 id="contact-topics" className="px-4 pt-4 pb-3 text-lg font-semibold sm:px-6">Perguntas frequentes</h2>
        {questions.map(({ title, Icon, answer }) => (
          <details name="duvidas-da-loja" key={title} className="group border-t border-blush-100 open:bg-blush-50/50">
            <summary className="flex min-h-14 list-none items-center gap-3 px-4 py-2 text-sm marker:content-none hover:bg-blush-50 sm:px-6">
              <Icon size={19} className="shrink-0 text-magenta-700" aria-hidden />
              <span className="flex-1">{title}</span>
              <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <div className="px-4 pb-4 text-sm leading-6 text-ink-700 sm:pr-6 sm:pl-14">{answer}</div>
          </details>
        ))}
      </section>

      <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-blush-200 bg-white p-4 sm:p-6" aria-labelledby="direct-support">
        <div className="min-w-0">
          <h2 id="direct-support" className="text-lg font-semibold">Precisa de mais ajuda?</h2>
          {store.businessHours && <p className="mt-1 text-sm text-ink-700">{store.businessHours}</p>}
          {store.contactEmail && <a className="text-link mt-1 inline-block break-all text-sm" href={'mailto:' + store.contactEmail}>{store.contactEmail}</a>}
        </div>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Fale conosco via WhatsApp" className="btn-cart w-full gap-2 px-5 sm:w-auto">
            <WhatsAppIcon /> Fale conosco
          </a>
        )}
      </section>
    </main>
  );
}
