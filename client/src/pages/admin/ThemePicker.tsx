import { useToastFeedback } from '../../components/feedback/Toast';
import { useQueryClient } from '@tanstack/react-query';
import { apiSend, ApiError } from '../../services/api';
import { useRef, useState } from 'react';
import { HomePage } from '../HomePage';
import { useHome } from '../../context/ShopContext';
import { Panel } from './ui';

const themes = ['rosa', 'verde', 'azul', 'roxo', 'terracota', 'turquesa'];

function Preview({ theme, label }: { theme: string; label: string }) {
  const home = useHome();
  return <div data-theme={theme} className="min-w-0 overflow-hidden rounded-2xl border border-blush-200 bg-white text-ink-900">
    <h3 className="bg-blush-50 p-3 text-sm font-semibold text-magenta-700">{label} · <span className="capitalize">{theme}</span></h3>
    <div className="h-[45dvh] overflow-auto overscroll-contain" tabIndex={0} aria-label={label}>
      {home.isError ? <p>Não foi possível carregar a loja.</p> : home.isLoading ? <p>Carregando loja…</p> :
        <div inert className="theme-preview"><HomePage /></div>}
    </div>
  </div>;
}

export function ThemePicker({ current }: { current: string }) {
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useToastFeedback(error, 'warning');
  const [success, setSuccess] = useState('');
  useToastFeedback(success, 'success');
  async function apply() {
    if (candidate === current || saving) return;
    setSaving(true);
    setError('');
    try {
      await apiSend('/api/admin/settings/theme', 'PATCH', { theme: candidate });
      await Promise.all([client.invalidateQueries({ queryKey: ['admin', 'settings'] }), client.invalidateQueries({ queryKey: ['home'] })]);
      setSuccess('Cor ' + candidate + ' aplicada à loja e ao painel.');
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof ApiError && [401,403].includes(err.status)
        ? 'Entre novamente como administrador para alterar a cor.'
        : 'Não foi possível confirmar a mudança. Confira sua conexão e tente aplicar a cor novamente.');
    } finally {
      setSaving(false);
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [candidate, setCandidate] = useState(current);
  function palette(selected: string, pick: (theme: string) => void) {
    return <div className="flex flex-wrap gap-2">
      {themes.map(theme => <button type="button" key={theme} data-theme={theme} aria-pressed={theme === selected} disabled={saving}
        onClick={() => pick(theme)}
        className="flex items-center gap-2 rounded-full border border-blush-200 bg-white px-3 py-2 text-sm capitalize hover:bg-blush-50 aria-pressed:border-magenta-700 aria-pressed:ring-1 aria-pressed:ring-magenta-700">
        <span className="size-5 rounded-full bg-magenta-700" />{theme}
      </button>)}
    </div>;
  }
  return <Panel title="Cor da loja">
    <p className="mb-4 text-sm">Cor em uso <strong className="capitalize">{current}</strong> · Clique em outra cor para comparar e aplicar.</p>
    {palette(current, theme => { setError(''); setSuccess(''); setCandidate(theme); setOpen(true); dialog.current?.showModal(); })}
    {success && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{success} <a className="underline" href="/" target="_blank" rel="noreferrer">Ver loja</a></p>}
    <dialog onCancel={event => { if (saving) event.preventDefault(); }} ref={dialog} onClose={() => setOpen(false)} aria-label="Comparar cores da loja" className="m-auto max-h-[95dvh] w-[min(96vw,1200px)] overflow-y-auto rounded-3xl bg-white p-4 text-ink-900 backdrop:bg-ink-900/50 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Prévia da loja</h2>
        <button type="button" disabled={saving} className="text-link" onClick={() => dialog.current?.close()}>Fechar</button>
      </div>
      {palette(candidate, color => { setError(''); setCandidate(color); })}
      <div className="my-4 grid gap-3 md:grid-cols-2">
        {open && <Preview theme={current} label="Atual" />}
        {open && <Preview theme={candidate} label="Prévia" />}
      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 bg-white py-2">
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : <p className="text-sm">
          {candidate === current ? 'Essa cor já está em uso. Selecione outra para comparar.' : 'Ao aplicar, a nova cor será salva e ficará visível para os clientes.'}
        </p>}
        <button type="button" className="btn-cart w-auto px-5" disabled={saving || candidate === current} onClick={() => void apply()}>
          {saving ? 'Aplicando…' : candidate === current ? 'Cor atual' : 'Aplicar ' + candidate}
        </button>
      </div>
    </dialog>
  </Panel>;
}
