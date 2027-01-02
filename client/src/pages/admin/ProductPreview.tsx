import { Eye, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { ProductDescription } from '../../components/catalog/ProductDescription';
import { BrandArt } from '../../components/visuals/BrandArt';
import { formatBRL } from '../../utils/money';
import { Preview, type Media } from './ProductMedia';

type Props = {
  name: string;
  category?: string;
  shortDescription: string;
  description: string;
  price: number | null;
  sale: number | null;
  stock: number;
  media: Media;
};

export function ProductPreview({ name, category, shortDescription, description, price, sale, stock, media }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [optionPhoto, setOptionPhoto] = useState<File | string | null>(null);
  const selected = media.photos[photo];
  const source = optionPhoto ?? (selected instanceof File ? selected : selected?.imageUrl);
  const promotional = price !== null && sale !== null && sale < price;

  return (
    <>
      <button type="button" className="admin-secondary-button mb-1 min-h-11 gap-2" onClick={() => {
        setPhoto(0);
        setOptionPhoto(null);
        setOpen(true);
        dialog.current?.showModal();
      }}><Eye aria-hidden size={16} /> Prévia do produto</button>
      <dialog ref={dialog} aria-labelledby="product-preview-title" onClose={() => setOpen(false)}
        className="m-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto rounded-2xl bg-blush-50 p-4 text-ink-900 shadow-xl backdrop:bg-black/45 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="product-preview-title" className="font-semibold">Prévia do produto</h2>
          <button type="button" className="admin-secondary-button min-h-11" aria-label="Fechar prévia" onClick={() => dialog.current?.close()}><X aria-hidden size={18} /></button>
        </div>
        {open && (
          <>
            <div className="grid items-start gap-5 sm:grid-cols-2">
              <div>
                <div className="aspect-square overflow-hidden rounded-2xl border border-blush-200 bg-white">
                  {source ? <Preview source={source} /> : <BrandArt label={name || 'Produto'} fit="contain" />}
                </div>
                {media.photos.length > 1 && <div className="mt-2 flex flex-wrap gap-2">
                  {media.photos.map((item, index) => <button key={index} type="button" aria-label={'Ver foto ' + (index + 1)}
                    aria-pressed={!optionPhoto && photo === index} onClick={() => { setPhoto(index); setOptionPhoto(null); }}
                    className="size-12 overflow-hidden rounded-lg border border-blush-200 bg-white aria-pressed:border-magenta-700">
                    <Preview source={item instanceof File ? item : item.imageUrl} />
                  </button>)}
                </div>}
              </div>
              <div className="min-w-0 space-y-3">
                {category && <p className="text-sm text-magenta-700">{category}</p>}
                <p className="break-words text-2xl font-semibold">{name.trim() || 'Nome do produto'}</p>
                {shortDescription && <p className="break-words text-sm text-ink-700">{shortDescription}</p>}
                <p className="text-2xl font-semibold text-price">
                  {promotional && <del className="mr-2 text-base font-normal text-ink-500">{formatBRL(price)}</del>}
                  {price === null ? 'Preço a definir' : formatBRL(promotional ? sale : price)}
                </p>
                {media.groups.filter(group => group.name.trim()).map((group, index) => (
                  <div key={index}>
                    <p className="mb-1 text-sm font-medium">{group.name}</p>
                    <div className="flex flex-wrap gap-2">
                      {group.options.filter(option => option.name.trim()).map((option, idx) => {
                        const image = option.file ?? option.imageUrl;
                        return image ? <button type="button" key={idx} className="admin-secondary-button min-h-11" onClick={() => setOptionPhoto(image)}>{option.name}</button>
                          : <span key={idx} className="rounded-lg border border-blush-200 px-3 py-2 text-sm">{option.name}</span>;
                      })}
                    </div>
                  </div>
                ))}
                <p className="text-sm">{stock > 0 ? 'Disponível para compra' : 'Sem estoque'}</p>
              </div>
            </div>
            {description.trim() && <section className="mt-5 rounded-xl border border-blush-200 bg-white p-4">
              <h3 className="mb-2 text-lg font-semibold">Detalhes do produto</h3>
              <ProductDescription value={description} />
            </section>}
          </>
        )}
      </dialog>
    </>
  );
}
