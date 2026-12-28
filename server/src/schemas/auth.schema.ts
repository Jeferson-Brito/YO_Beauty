import { z } from 'zod';

const passwordRules = {
  letter: /[A-Za-z]/,
  number: /[0-9]/,
} as const;

const givenName = z.string().trim().min(2, 'Informe o nome.').max(40);
const familyName = z.string().trim().min(2, 'Informe o sobrenome.').max(60);

export const registerSchema = z
  .object({
    firstName: givenName,
    lastName: familyName,
    email: z.string().trim().email('Informe um e-mail válido.').transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(8, 'A senha deve ter pelo menos 8 caracteres.')
      .max(72, 'A senha deve ter no máximo 72 caracteres.')
      .regex(passwordRules.letter, 'A senha deve conter ao menos uma letra.')
      .regex(passwordRules.number, 'A senha deve conter ao menos um número.'),
    acceptedTerms: z.boolean().refine((value) => value, 'Aceite os termos de uso e a política de privacidade.'),
  })
  .transform((value) => ({
    name: `${value.firstName} ${value.lastName}`,
    email: value.email,
    password: value.password,
  }));

export const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Informe a senha.').max(72),
});

export const googleLoginSchema = z.object({
  credential: z.string().trim().min(20).max(8000),
  acceptedTerms: z.boolean().optional(),
});

export const adminAccountSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do administrador.').max(80),
  email: z.string().trim().email('Informe um e-mail válido.').transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(10, 'A senha do administrador deve ter pelo menos 10 caracteres.')
    .max(72)
    .regex(passwordRules.letter, 'A senha deve conter ao menos uma letra.')
    .regex(passwordRules.number, 'A senha deve conter ao menos um número.'),
});
