import { useToastFeedback } from '../../components/feedback/Toast';
import { CloudUpload, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Variant } from '../../types/catalog';
import type { AdminImage } from '../../types/admin';
import { apiUpload, apiSend } from '../../services/api';

type Photo = AdminImage | File;
type Option = Variant['options'][number] & { file?: File };
type Group = { name: string; options: Option[] };
export type Media = { photos: Photo[]; groups: Group[] };

export function Preview({ source }: { source: File | string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (typeof source === 'string') return;
    const preview = URL.createObjectURL(source);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [source]);
  return <img src={typeof source === 'string' ? source : url || undefined} alt="" className="size-full object-contain" />;
}

export async function prepareGroups(groups: Group[]) {
  const result: Variant[] = [];
  for (const group of groups) {
    const options = [];
    for (const option of group.options) {
      const imageUrl = option.file ? (await apiUpload<{data: {imageUrl: string}}>('/api/admin/variant-images', option.file)).data.imageUrl : option.imageUrl;
      options.push({ name: option.name, imageUrl });
    }
    result.push({ name: group.name, options });
  }
  return result;
}

export async function savePhotos(id: string, previous: AdminImage[], photos: Photo[]) {
  const path = '/api/admin/products/' + id + '/images';
  const removed = previous.filter(old => !photos.some(photo => !(photo instanceof File) && photo.id === old.id));
  const imageIds = [];
  for (const photo of photos) {
    if (!(photo instanceof File)) {
      imageIds.push(photo.id);
      continue;
    }
    const old = removed.shift();
    const response = await apiUpload<{data: AdminImage}>(old ? path + '/' + old.id : path, photo, {}, old ? 'PUT' : 'POST');
    imageIds.push(response.data.id);
  }
  for (const old of removed) await apiSend(path + '/' + old.id, 'DELETE');
  if (imageIds.length > 1) await apiSend(path + '/reorder', 'PATCH', { imageIds });
}

const accept = 'image/jpeg,image/png,image/webp,image/gif';
const empty = () => ({ name: '', imageUrl: null });
const link = 'min-h-11 content-center cursor-pointer text-xs font-semibold text-magenta-700 hover:underline';
const field = 'min-w-0 rounded-xl border border-blush-200 bg-white px-3 py-2 text-sm';

export function ProductMedia({ value, change, busy, section }: { value: Media; change: (value: Media) => void; busy: boolean; section: 'photos' | 'variants' }) {
  const { photos, groups } = value;
  const photoPicker = useRef<HTMLInputElement>(null);
  const [warning, setWarning] = useState('');
  useToastFeedback(warning, 'warning');
  const gallery = (next: Photo[]) => { setWarning(''); change({ ...value, photos: next }); };
  function addPhotos(files: File[]) {
    if (busy || !files.length) return;
    if (files.some(file => !accept.split(',').includes(file.type))) {
      setWarning('Escolha imagens em JPG, PNG, WebP ou GIF.');
      return;
    }
    if (files.length + photos.length > 5) {
      setWarning('Selecione até ' + (5 - photos.length) + ' foto(s) adicionais.');
      return;
    }
    gallery([...photos, ...files]);
  }
  const update = (i: number, next: Group) => change({ ...value, groups: groups.map((g, j) => i === j ? next : g) });
  return <fieldset disabled={busy} className="min-w-0 space-y-6">
    {section === 'photos' && <div>
      <p className="mt-1 text-sm text-ink-500">A primeira foto aparece na vitrine. Salve o produto para confirmar as alterações.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-8">
        {photos.map((photo, i) => <div key={i} className={i === 0 ? "col-span-2 grid min-w-0 gap-2 rounded-xl border border-blush-200 p-2 text-center xl:col-span-4" : "grid min-w-0 gap-2 rounded-2xl border border-blush-200 p-2 text-center"}>
          <div className="h-24"><Preview source={photo instanceof File ? photo : photo.imageUrl} /></div>
          {i ? <button className={link} type="button" onClick={() => gallery([photo, ...photos.filter((_, j) => i !== j)])}>Usar como capa</button> : <strong className="text-xs">Capa</strong>}
          <div className="flex flex-wrap justify-center gap-x-2">
            <label className={link}>Trocar<input className="sr-only" type="file" accept={accept} onChange={e => {
              const file = e.target.files?.[0];
              if (file) gallery(photos.map((p, j) => i === j ? file : p));
              e.target.value = '';
            }} /></label>
            <button className={link} type="button" onClick={() => gallery(photos.filter((_, j) => j !== i))}>Remover</button>
          </div>
        </div>)}
        {photos.length < 5 && <input ref={photoPicker} hidden type="file" multiple accept={accept} onChange={event => {
          addPhotos(Array.from(event.target.files ?? []));
          event.target.value = '';
        }} />}
        {Array.from({ length: 5 - photos.length }, (_, index) => {
          const position = photos.length + index + 1;
          return <button key={position} type="button"
            className={`grid min-h-24 place-content-center justify-items-center gap-1 rounded-lg border border-dashed border-blush-200 bg-blush-50 px-2 py-3 text-center text-xs text-ink-700 hover:border-magenta-400 ${position === 1 ? 'col-span-2 xl:col-span-4' : ''}`}
            onClick={() => photoPicker.current?.click()}
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); addPhotos(Array.from(event.dataTransfer.files)); }}
          >
            {position === 1 ? <CloudUpload aria-hidden size={22} /> : <Plus aria-hidden size={16} />}
            <span className="font-medium">{position === 1 ? 'Selecionar ou arrastar fotos' : `Foto ${position}`}</span>
            {position === 1 && <span>JPG, PNG, WebP ou GIF</span>}
          </button>;
        })}
      </div>
      {warning && <p role="alert" className="mt-2 text-sm text-magenta-700">{warning}</p>}
    </div>}
    {section === 'variants' && <div className="space-y-3">
      <p className="text-sm text-ink-500">Crie um grupo para cada escolha, como cor ou tamanho. Você pode adicionar uma foto por opção e controlar o estoque por combinação.</p>
      {groups.map((group, i) => {
        const options = group.options;
        const patch = (j: number, partial: Partial<Option>) => update(i, { ...group, options: options.map((o, k) => k === j ? { ...o, ...partial } : o) });
        return <div key={i} className="space-y-3 rounded-2xl bg-blush-50 p-4">
          <div className="flex items-center gap-3">
            <input className={field + ' flex-1 font-semibold'} aria-label="Nome da variação" placeholder="Cor, modelo, tamanho…" maxLength={48} value={group.name} onChange={e => update(i, { ...group, name: e.target.value })} />
            <button type="button" className={link} onClick={() => change({ ...value, groups: groups.filter((_, k) => k !== i) })}>Excluir grupo</button>
          </div>
          {options.map((o, j) => <div key={j} className="flex flex-wrap items-center gap-3">
            <label className={link + ' grid size-16 place-items-center overflow-hidden rounded-xl border border-blush-200 bg-white focus-within:ring-2'}>
              {o.file || o.imageUrl ? <Preview source={o.file || o.imageUrl!} /> : '+ Foto'}
              <input type="file" className="sr-only" accept={accept} aria-label={'Foto de ' + (o.name || 'opção')} onChange={e => {
                const file = e.target.files?.[0];
                if (file) patch(j, { file });
                e.target.value = '';
              }} />
            </label>
            <input className={field + ' flex-1'} maxLength={48} placeholder="Ex. Vermelho" aria-label="Nome da opção" value={o.name} onChange={e => patch(j, { name: e.target.value })} />
            {(o.file || o.imageUrl) && <button type="button" className={link} onClick={() => patch(j, { file: undefined, imageUrl: null })}>Tirar foto</button>}
            {options.length > 1 && <button type="button" className={link} onClick={() => update(i, { ...group, options: options.filter((_, k) => k !== j) })}>Excluir opção</button>}
          </div>)}
          {options.length < 60 && <button type="button" className={link} onClick={() => update(i, { ...group, options: [...options, empty()] })}>+ Adicionar opção</button>}
        </div>;
      })}
      {groups.length < 8 && <button type="button" className="admin-secondary-button" onClick={() => change({ ...value, groups: [...groups, { name: '', options: [empty()] }] })}>+ Adicionar variação</button>}
    </div>}
  </fieldset>;
}
