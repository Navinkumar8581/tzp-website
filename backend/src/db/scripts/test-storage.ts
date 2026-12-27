import crypto from 'node:crypto';
import { env, isB2Configured } from '../../config/env.js';
import {
  deleteStoredObject,
  getAccessUrl,
  getStorageStatus,
  normalizeB2Endpoint,
  uploadBuffer,
} from '../../services/storageService.js';

async function main() {
  const status = getStorageStatus();
  console.log('Storage status:', {
    configuredDriver: status.configuredDriver,
    activeDriver: status.activeDriver,
    b2Configured: status.b2Configured,
    bucketName: status.bucketName,
    bucketIsPublic: status.bucketIsPublic,
    endpoint: env.STORAGE_DRIVER === 'b2' ? normalizeB2Endpoint(env.B2_ENDPOINT) : '(local)',
    region: env.STORAGE_DRIVER === 'b2' ? env.B2_REGION : '(local)',
  });

  if (env.STORAGE_DRIVER !== 'b2') {
    console.log(
      '\nSTORAGE_DRIVER is currently "local". To test Backblaze B2, set STORAGE_DRIVER=b2 and your B2_* values in backend/.env, then re-run: npm.cmd run storage:test'
    );
    return;
  }

  if (!isB2Configured) {
    console.error(
      '\nERROR: STORAGE_DRIVER=b2, but one or more B2_* variables are missing or still placeholder values (YOUR_*).'
    );
    process.exit(1);
  }

  const nonce = crypto.randomUUID();
  const payload = Buffer.from(`TZP Backblaze B2 health check ${nonce}`, 'utf8');
  let uploadedKey: string | null = null;

  try {
    console.log('\n1) Uploading temporary test object to Backblaze B2...');
    const uploaded = await uploadBuffer({
      buffer: payload,
      originalFilename: `tzp-health-${nonce}.txt`,
      mimeType: 'text/plain',
      prefix: 'gallery',
      visibility: 'private',
    });
    uploadedKey = uploaded.objectKey;
    console.log('   OK -> uploaded object key:', uploaded.objectKey);

    console.log('2) Generating presigned GET URL and verifying download...');
    const signedUrl = await getAccessUrl({
      storageProvider: 'b2',
      objectKey: uploaded.objectKey,
      publicUrl: null,
    });
    const res = await fetch(signedUrl);
    if (!res.ok) {
      throw new Error(`Presigned URL GET failed with HTTP ${res.status} ${res.statusText}`);
    }
    const downloaded = await res.text();
    if (downloaded !== payload.toString('utf8')) {
      throw new Error('Downloaded content did not match uploaded test bytes.');
    }
    console.log('   OK -> presigned URL download verified (bytes match).');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { name?: string; Code?: string }).Code || (err as { name?: string }).name || '';
    console.error('\nBackblaze B2 test FAILED:', code ? `${code}: ${msg}` : msg);

    if (/InvalidAccessKeyId|SignatureDoesNotMatch/i.test(`${code} ${msg}`)) {
      console.error('Hint: Double-check B2_KEY_ID, B2_APPLICATION_KEY, B2_ENDPOINT, and B2_REGION in backend/.env.');
    } else if (/NoSuchBucket/i.test(`${code} ${msg}`)) {
      console.error('Hint: Check B2_BUCKET_NAME spelling and confirm it belongs to the same region as B2_ENDPOINT.');
    } else if (/AccessDenied|Unauthorized/i.test(`${code} ${msg}`)) {
      console.error('Hint: Ensure your Application Key has Read and Write permissions scoped to this bucket.');
    }
    process.exitCode = 1;
  } finally {
    if (uploadedKey) {
      console.log('3) Cleaning up temporary test object...');
      try {
        await deleteStoredObject({ storageProvider: 'b2', objectKey: uploadedKey });
        console.log('   OK -> deleted:', uploadedKey);
      } catch (cleanupErr) {
        console.error('   WARNING -> could not delete test object:', uploadedKey, cleanupErr);
      }
    }
  }

  if (!process.exitCode) {
    console.log('\nPASS: Backblaze B2 upload, presigned download, and delete all succeeded!');
  }
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
