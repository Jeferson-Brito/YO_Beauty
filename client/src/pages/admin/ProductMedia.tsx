import { useToastFeedback } from '../../components/feedback/Toast';
import { useEffect, useState } from 'react';
import type { Variant } from '../../types/catalog';
import type { AdminImage } from '../../types/admin';
import { apiUpload, apiSend } from '../../services/api';

type Photo = AdminImage | File;
type Option = Variant['options'][number] & { file?: File };
type Group = { name: string; options: Option[] };
export type Media = { photos: Photo[]; groups: Group[] };

function Preview({ source }: { source: File | string }) {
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

export function ProductMedia({ value, change, busy }: { value: Media; change: (value: Media) => void; busy: boolean }) {
  const { photos, groups } = value;
  const [warning, setWarning] = useState('');
  useToastFeedback(warning, 'warning');
  const gallery = (next: Photo[]) => { setWarning(''); change({ ...value, photos: next }); };
  const update = (i: number, next: Group) => change({ ...value, groups: groups.map((g, j) => i === j ? next : g) });
  return <fieldset disabled={busy} className="space-y-6 border-t border-blush-100 pt-5">
    <div>
      <h2 className="font-semibold">Fotos do produto · {photos.length}/5</h2>
      <p className="mt-1 text-sm text-ink-500">A primeira foto aparece na vitrine. Salve o produto para confirmar as alterações.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {photos.map((photo, i) => <div key={i} className="grid w-32 gap-2 rounded-2xl border border-blush-200 p-2 text-center">
          <div className="h-24"><Preview source={photo instanceof File ? photo : photo.imageUrl} /></div>
          {i ? <button className={link} type="button" onClick={() => gallery([photo, ...photos.filter((_, j) => i !== j)])}>Usar como capa</button> : <strong className="text-xs">Capa</strong>}
          <div className="flex justify-around">
            <label className={link}>Trocar<input className="sr-only" type="file" accept={accept} onChange={e => {
              const file = e.target.files?.[0];
              if (file) gallery(photos.map((p, j) => i === j ? file : p));
              e.target.value = '';
            }} /></label>
            <button className={link} type="button" onClick={() => gallery(photos.filter((_, j) => j !== i))}>Remover</button>
          </div>
        </div>)}
        {photos.length < 5 && <label className="grid min-h-28 w-32 cursor-pointer place-items-center rounded-2xl border border-dashed border-magenta-400 bg-blush-50 text-sm font-semibold text-magenta-700 focus-within:ring-2">
          + Fotos<input type="file" multiple accept={accept} className="sr-only" onChange={e => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length + photos.length > 5) return setWarning('Selecione até ' + (5 - photos.length) + ' foto(s) adicionais.');
            gallery([...photos, ...files]);
          }} />
        </label>}
      </div>
      {warning && <p role="alert" className="mt-2 text-sm text-magenta-700">{warning}</p>}
    </div>
    <div className="space-y-3">
      <h2 className="font-semibold">Variações</h2>
      <p className="text-sm text-ink-500">Crie um grupo para cada escolha, como cor ou tamanho. Todas as combinações compartilham preço e estoque. Uma foto por opção é recomendada e opcional.</p>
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
    </div>
  </fieldset>;
}
