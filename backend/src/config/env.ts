import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const boolFromEnv = z
  .string()
  .optional()
  .transform((val) => val === 'true' || val === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  APP_NAME: z.string().default('Tech Zen Pathshala API'),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173'),

  JWT_SECRET: z.string().min(16).default('dev-only-change-this-secret-before-production-32c'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  COOKIE_SECURE: boolFromEnv,
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_NAME: z.string().default('tech_zen_pathshala'),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  DB_SSL: boolFromEnv,

  STORAGE_DRIVER: z.enum(['local', 'b2']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('./uploads-dev'),
  PUBLIC_BASE_URL: z.string().default('http://localhost:5000'),

  B2_ENDPOINT: z.string().optional().default(''),
  B2_REGION: z.string().optional().default('us-west-004'),
  B2_BUCKET_NAME: z.string().optional().default(''),
  B2_KEY_ID: z.string().optional().default(''),
  B2_APPLICATION_KEY: z.string().optional().default(''),
  B2_PUBLIC_BASE_URL: z.string().optional().default(''),
  B2_BUCKET_IS_PUBLIC: boolFromEnv,
  B2_PRESIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),

  MAX_IMAGE_SIZE_BYTES: z.coerce.number().int().default(5 * 1024 * 1024),
  MAX_DOC_SIZE_BYTES: z.coerce.number().int().default(20 * 1024 * 1024),

  RATE_LIMIT_LOGIN_MAX: z.coerce.number().int().default(10),
  RATE_LIMIT_LOGIN_WINDOW_MS: z.coerce.number().int().default(15 * 60 * 1000),
  RATE_LIMIT_ADMISSION_MAX: z.coerce.number().int().default(10),
  RATE_LIMIT_ADMISSION_WINDOW_MS: z.coerce.number().int().default(15 * 60 * 1000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'production') {
  if (
    env.JWT_SECRET.startsWith('dev-only-') ||
    env.JWT_SECRET.includes('REPLACE_WITH') ||
    env.JWT_SECRET.length < 32
  ) {
    throw new Error('Production requires a strong JWT_SECRET (minimum 32 random characters).');
  }
}

export const allowedOrigins = env.ALLOWED_ORIGINS.split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const isB2Configured = Boolean(
  env.STORAGE_DRIVER === 'b2' &&
    env.B2_ENDPOINT &&
    !env.B2_ENDPOINT.includes('YOUR_') &&
    env.B2_BUCKET_NAME &&
    !env.B2_BUCKET_NAME.startsWith('YOUR_') &&
    env.B2_KEY_ID &&
    env.B2_APPLICATION_KEY &&
    !env.B2_KEY_ID.startsWith('YOUR_') &&
    !env.B2_APPLICATION_KEY.startsWith('YOUR_')
);
