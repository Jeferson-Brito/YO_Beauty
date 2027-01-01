import { randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { createSessionToken, hashPassword, hashSessionToken, verifyPassword } from '../lib/password';
import { sessionRepository, userRepository } from '../repositories/user.repository';

let dummyPasswordHash: Promise<string> | null = null;

function invalidPasswordHash(): Promise<string> {
  dummyPasswordHash ??= hashPassword('senha-indisponivel-yo-beauty');
  return dummyPasswordHash;
}

async function openSession(user: { id: string; name: string; email: string; role: 'ADMIN' | 'CLIENT'; active: boolean; googleSub?: string | null }) {
  const { token, tokenHash } = createSessionToken();
  const expiresAt = new Date(Date.now() + env.SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sessionRepository.create({ userId: user.id, tokenHash, expiresAt });
  return { token, user: publicUser(user) };
}

function publicUser<T extends { id: string; name: string; email: string; role: 'ADMIN' | 'CLIENT'; active: boolean; googleSub?: string | null }>(
  user: T,
) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    canChangePassword: !user.googleSub,
  };
}

export const authService = {
  async register(input: { name: string; email: string; password: string }) {
    const existing = await userRepository.findByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'Este e-mail já está cadastrado.', 'EMAIL_IN_USE');
    }
    const user = await userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: 'CLIENT',
    });
    return publicUser(user);
  },

  async login(input: { email: string; password: string }) {
    const user = await userRepository.findByEmail(input.email);
    const passwordMatches = await verifyPassword(input.password, user?.passwordHash ?? (await invalidPasswordHash()));
    if (!user || !user.active || !passwordMatches) {
      throw new AppError(401, 'E-mail ou senha inválidos.', 'INVALID_CREDENTIALS');
    }

    return openSession(user);
  },

  async loginWithGoogle(credential: string, acceptedTerms = false) {
    if (!env.GOOGLE_CLIENT_ID) {
      throw new AppError(503, 'O login com Google ainda não está configurado.', 'GOOGLE_NOT_CONFIGURED');
    }
    const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
    let payload: { sub?: string; email?: string; email_verified?: boolean; name?: string } | undefined;
    try {
      const ticket = await client.verifyIdToken({ idToken: credential, audience: env.GOOGLE_CLIENT_ID });
      payload = ticket.getPayload();
    } catch {
      throw new AppError(401, 'Não foi possível confirmar a conta Google.', 'GOOGLE_INVALID');
    }
    const email = payload?.email?.trim().toLowerCase();
    if (!payload?.sub || !email || payload.email_verified !== true) {
      throw new AppError(401, 'Não foi possível confirmar a conta Google.', 'GOOGLE_INVALID');
    }

    const linked = await prisma.user.findUnique({ where: { googleSub: payload.sub } });
    if (linked) {
      if (!linked.active) throw new AppError(403, 'Esta conta está inativa.', 'INACTIVE');
      return openSession(linked);
    }

    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new AppError(
        409,
        'Este e-mail já possui cadastro. Entre com e-mail e senha.',
        'EMAIL_IN_USE',
      );
    }

    if (!acceptedTerms) {
      throw new AppError(422, 'Aceite os termos de uso e a política de privacidade para criar sua conta.', 'TERMS_REQUIRED');
    }

    const name = (payload.name?.trim() || email.split('@')[0] || 'Cliente').slice(0, 80);
    const created = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(randomBytes(32).toString('hex')),
        role: 'CLIENT',
        googleSub: payload.sub,
      },
    });
    return openSession(created);
  },

  async authenticate(token: string) {
    const session = await sessionRepository.findValid(hashSessionToken(token));
    if (!session || session.expiresAt.getTime() <= Date.now() || !session.user.active) {
      throw new AppError(401, 'Sessão inválida ou expirada.', 'UNAUTHENTICATED');
    }
    return publicUser(session.user);
  },

  async updateProfile(userId: string, name: string) {
    const user = await prisma.user.update({ where: { id: userId, active: true }, data: { name } });
    return publicUser(user);
  },

  async changePassword(userId: string, token: string, input: { currentPassword: string; newPassword: string }) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user?.active) throw new AppError(401, 'Sessão inválida ou expirada.', 'UNAUTHENTICATED');
    if (user.googleSub) throw new AppError(403, 'A senha desta conta é gerenciada pelo Google.', 'GOOGLE_ACCOUNT');
    if (user.role === 'ADMIN' && input.newPassword.length < 10) {
      throw new AppError(422, 'A nova senha deve ter pelo menos 10 caracteres.', 'PASSWORD_TOO_SHORT');
    }
    if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new AppError(400, 'Senha atual incorreta.', 'INVALID_CURRENT_PASSWORD');
    }

    const passwordHash = await hashPassword(input.newPassword);
    await prisma.$transaction(async tx => {
      const updated = await tx.user.updateMany({
        where: { id: userId, active: true, passwordHash: user.passwordHash },
        data: { passwordHash },
      });
      if (updated.count !== 1) throw new AppError(409, 'A senha já foi alterada. Tente novamente.', 'PASSWORD_CHANGED');
      await tx.session.deleteMany({ where: { userId, tokenHash: { not: hashSessionToken(token) } } });
    });
  },

  async logout(token: string | undefined) {
    if (!token) return;
    await sessionRepository.deleteByHash(hashSessionToken(token));
  },
};
