import fs from 'node:fs/promises';
import path from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env, isB2Configured } from '../config/env.js';
import { generateSafeObjectKey, sha256 } from '../utils/security.js';
import { AppError } from '../utils/errors.js';

export type StoragePrefix =
  | 'branding'
  | 'hero'
  | 'courses'
  | 'coaching'
  | 'gallery'
  | 'library/school'
  | 'library/computer'
  | 'students/photos'
  | 'students/docs'
  | 'teachers/photos'
  | 'questions/images';

export interface StoredFileResult {
  storageProvider: 'b2' | 'local';
  bucketName: string | null;
  objectKey: string;
  originalFilename: string;
  mimeType: string;
  fileExtension: string;
  fileSizeBytes: number;
  visibility: 'public' | 'private';
  publicUrl: string | null;
  checksumSha256: string;
}

let s3Client: S3Client | null = null;

export function normalizeB2Endpoint(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function getB2Client(): S3Client {
  if (!isB2Configured) {
    throw new AppError(
      503,
      'Backblaze B2 storage is not configured yet. Please set B2_* variables in backend .env.',
      'B2_NOT_CONFIGURED'
    );
  }
  if (!s3Client) {
    s3Client = new S3Client({
      endpoint: normalizeB2Endpoint(env.B2_ENDPOINT),
      region: env.B2_REGION.trim(),
      credentials: {
        accessKeyId: env.B2_KEY_ID.trim(),
        secretAccessKey: env.B2_APPLICATION_KEY.trim(),
      },
      forcePathStyle: true,
      // Required for reliable Backblaze B2 S3-compatible compatibility with AWS SDK v3.729+
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return s3Client;
}

function resolveLocalPath(objectKey: string): string {
  const baseDir = path.resolve(env.LOCAL_UPLOAD_DIR);
  const fullPath = path.resolve(baseDir, objectKey);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new AppError(400, 'Invalid object key path', 'INVALID_OBJECT_KEY');
  }
  return fullPath;
}

export function getStorageStatus() {
  return {
    configuredDriver: env.STORAGE_DRIVER,
    activeDriver: isB2Configured ? 'b2' : 'local',
    b2Configured: isB2Configured,
    bucketName: isB2Configured ? env.B2_BUCKET_NAME : null,
    bucketIsPublic: env.B2_BUCKET_IS_PUBLIC,
  };
}

export async function uploadBuffer(params: {
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  prefix: StoragePrefix;
  visibility?: 'public' | 'private';
}): Promise<StoredFileResult> {
  const visibility = params.visibility ?? 'public';
  const { objectKey, extension } = generateSafeObjectKey(params.prefix, params.originalFilename);
  const checksumSha256 = sha256(params.buffer);

  if (env.STORAGE_DRIVER === 'b2') {
    const client = getB2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.B2_BUCKET_NAME,
        Key: objectKey,
        Body: params.buffer,
        ContentType: params.mimeType,
        CacheControl:
          visibility === 'public'
            ? 'public, max-age=31536000, immutable'
            : 'private, max-age=300',
      })
    );

    const publicUrl =
      visibility === 'public' && env.B2_PUBLIC_BASE_URL
        ? `${env.B2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${objectKey}`
        : null;

    return {
      storageProvider: 'b2',
      bucketName: env.B2_BUCKET_NAME,
      objectKey,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      fileExtension: extension,
      fileSizeBytes: params.buffer.length,
      visibility,
      publicUrl,
      checksumSha256,
    };
  }

  // Local development fallback (NOT for production!)
  const destPath = resolveLocalPath(objectKey);
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(destPath, params.buffer);

  const publicUrl =
    visibility === 'public'
      ? `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/uploads-dev/${objectKey}`
      : null;

  return {
    storageProvider: 'local',
    bucketName: null,
    objectKey,
    originalFilename: params.originalFilename,
    mimeType: params.mimeType,
    fileExtension: extension,
    fileSizeBytes: params.buffer.length,
    visibility,
    publicUrl,
    checksumSha256,
  };
}

export async function deleteStoredObject(params: {
  storageProvider: 'b2' | 'local';
  objectKey: string;
}): Promise<void> {
  if (params.storageProvider === 'b2') {
    const client = getB2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: env.B2_BUCKET_NAME,
        Key: params.objectKey,
      })
    );
    return;
  }

  const targetPath = resolveLocalPath(params.objectKey);
  try {
    await fs.unlink(targetPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') throw err;
  }
}

export async function getAccessUrl(params: {
  storageProvider: 'b2' | 'local';
  objectKey: string;
  publicUrl: string | null;
  downloadFilename?: string;
  forceAttachment?: boolean;
}): Promise<string> {
  if (params.storageProvider === 'local') {
    return `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/uploads-dev/${params.objectKey}`;
  }

  if (params.publicUrl && env.B2_BUCKET_IS_PUBLIC && !params.forceAttachment) {
    return params.publicUrl;
  }

  const client = getB2Client();
  const cmd = new GetObjectCommand({
    Bucket: env.B2_BUCKET_NAME,
    Key: params.objectKey,
    ...(params.forceAttachment && params.downloadFilename
      ? {
          ResponseContentDisposition: `attachment; filename="${params.downloadFilename.replace(/["\\\r\n]/g, '')}"`,
        }
      : {}),
  });
  return getSignedUrl(client, cmd, { expiresIn: env.B2_PRESIGNED_URL_TTL_SECONDS });
}

export async function getPermanentMediaUrl(params: {
  mediaAssetId: number;
  storageProvider: 'b2' | 'local';
  publicUrl: string | null;
}): Promise<string> {
  if (params.storageProvider === 'local' && params.publicUrl) {
    return params.publicUrl;
  }
  if (params.publicUrl && env.B2_BUCKET_IS_PUBLIC) {
    return params.publicUrl;
  }
  return `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/api/v1/public/media/${params.mediaAssetId}`;
}
