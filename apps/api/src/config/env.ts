import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().optional().default(''),
  PGSSL: z.enum(['true', 'false']).default('false'),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')).default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  PAYMENTS_MODE: z.enum(['sandbox', 'live']).default('sandbox'),
  SQUAD_SECRET_KEY: z.string().optional().default(''),
  SQUAD_MERCHANT_ID: z.string().optional().default(''),
  PAYSTACK_SECRET_KEY: z.string().optional().default(''),
  FLUTTERWAVE_SECRET_KEY: z.string().optional().default(''),
  FLUTTERWAVE_WEBHOOK_HASH: z.string().optional().default(''),
  SUPER_ADMIN_EMAILS: z.string().optional().default(''),
  RESEND_API_KEY: z.string().optional().default(''),
  BREVO_API_KEY: z.string().optional().default(''),
  GMAIL_WEBHOOK_URL: z.string().optional().default(''),
  GMAIL_WEBHOOK_SECRET: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('CampusX <onboarding@campusx.site>'),
  SMTP_HOST: z.string().optional().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
  APP_URL: z.string().optional().default('https://campusx.site'),
  ALLOWED_ORIGINS: z.string().optional().default('http://localhost:8000,http://localhost:4000,https://campusx.site,https://www.campusx.site'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  superAdminEmails: parsed.data.SUPER_ADMIN_EMAILS.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  allowedOrigins: parsed.data.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};
