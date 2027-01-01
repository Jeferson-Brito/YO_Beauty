import { useToastFeedback } from '../components/feedback/Toast';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useShop } from '../context/ShopContext';
import { ApiError, apiSend } from '../services/api';
import type { SessionUser } from '../types/catalog';

function PasswordField({ name, label, current = false }: { name: string; label: string; current?: boolean }) {
  const [visible, setVisible] = useState(false);

  return (
    <label className="block text-sm font-medium">
      {label}
      <span className="relative mt-1.5 block">
        <input name={name} type={visible ? 'text' : 'password'} className="field pr-12" required
          autoComplete={current ? 'current-password' : 'new-password'} maxLength={72} />
        <button type="button" className="password-toggle" aria-pressed={visible}
          aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
          onClick={() => setVisible(value => !value)}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}

type Feedback = { message: string; failed?: boolean };

function FormFeedback({ feedback }: { feedback?: Feedback }) {
  if (!feedback) return null;
  return <p role={feedback.failed ? 'alert' : 'status'} className={`text-sm ${feedback.failed ? 'text-magenta-700' : 'text-emerald-800'}`}>{feedback.message}</p>;
}

export function AccountDetails({ user }: { user: SessionUser }) {
  const { refreshUser } = useShop();
  const [name, setName] = useState(user.name.includes('@') ? '' : user.name);
  const [profileFeedback, setProfileFeedback] = useState<Feedback>();
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>();
  useToastFeedback(profileFeedback?.message, profileFeedback?.failed ? 'warning' : 'success');
  useToastFeedback(passwordFeedback?.message, passwordFeedback?.failed ? 'warning' : 'success');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (nextName.length < 2) {
      setProfileFeedback({ message: 'Informe seu nome.', failed: true });
      return;
    }
    setSavingProfile(true);
    setProfileFeedback(undefined);
    try {
      await apiSend('/api/auth/me', 'PATCH', { name: nextName });
      setName(nextName);
      await refreshUser();
      setProfileFeedback({ message: 'Nome atualizado.' });
    } catch (error) {
      setProfileFeedback({ failed: true, message: error instanceof ApiError ? error.message : 'Não foi possível atualizar o nome. Tente novamente.' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const currentPassword = String(fields.get('currentPassword') ?? '');
    const newPassword = String(fields.get('newPassword') ?? '');
    if (newPassword !== fields.get('confirmation')) {
      setPasswordFeedback({ message: 'As novas senhas precisam ser iguais.', failed: true });
      return;
    }
    setSavingPassword(true);
    setPasswordFeedback(undefined);
    try {
      await apiSend('/api/auth/me/password', 'PATCH', { currentPassword, newPassword });
      form.reset();
      setPasswordFeedback({ message: 'Senha alterada. As sessões em outros dispositivos foram encerradas.' });
    } catch (error) {
      setPasswordFeedback({ failed: true, message: error instanceof ApiError ? error.message : 'Não foi possível alterar a senha. Tente novamente.' });
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="account-details-title">
      <h2 id="account-details-title" className="text-2xl font-semibold tracking-tight">Dados pessoais</h2>
      <form onSubmit={saveProfile} className="space-y-3 rounded-2xl border border-blush-200 bg-white p-4 sm:p-6">
        <label className="block text-sm font-medium">
          Nome completo
          <input className="field mt-1.5" autoComplete="name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={101} required />
        </label>
        <div className="text-sm">
          <p className="font-medium">E-mail da conta</p>
          <p className="mt-1 break-all text-ink-700">{user.email}</p>
        </div>
        <FormFeedback feedback={profileFeedback} />
        <button type="submit" className="btn-cart max-w-52" disabled={savingProfile || name.trim() === user.name}>
          {savingProfile ? 'Salvando…' : 'Salvar nome'}
        </button>
      </form>

      <section className="rounded-2xl border border-blush-200 bg-white p-4 sm:p-6" aria-labelledby="account-password-title">
        <h3 id="account-password-title" className="text-lg font-semibold">Alterar senha</h3>
        {user.canChangePassword === false ? (
          <p className="mt-2 text-sm text-ink-700">O acesso desta conta é feito pelo Google. Para alterar a senha, acesse as configurações da sua conta Google.</p>
        ) : (
          <form onSubmit={savePassword} className="mt-4 max-w-lg space-y-3">
            <PasswordField name="currentPassword" label="Senha atual" current />
            <PasswordField name="newPassword" label="Nova senha" />
            <PasswordField name="confirmation" label="Confirmar nova senha" />
            <p className="text-xs leading-5 text-ink-700">Use pelo menos {user.role === 'ADMIN' ? '10' : '8'} caracteres, com uma letra e um número.</p>
            <FormFeedback feedback={passwordFeedback} />
            <button type="submit" className="btn-cart max-w-52" disabled={savingPassword}>
              {savingPassword ? 'Alterando…' : 'Alterar senha'}
            </button>
          </form>
        )}
      </section>
    </section>
  );
}
