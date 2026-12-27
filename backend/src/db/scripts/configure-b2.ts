import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

function cleanValue(raw: string): string {
  return raw
    .trim()
    .replace(/^(endpoint|s3\s*endpoint|region|bucket|bucket\s*name|key\s*id|keyid|application\s*key|applicationkey)\s*:\s*/i, '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

function normalizeEndpoint(raw: string): string {
  const trimmed = cleanValue(raw).replace(/\/+$/, '');
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function detectRegion(endpoint: string): string {
  const match = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
  return match ? match[1] : '';
}

function upsertEnvKeys(content: string, updates: Record<string, string>): string {
  const lines = content.split(/\r?\n/);
  const seen = new Set<string>();
  const nextLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) return line;
    const key = line.slice(0, eqIndex).trim();
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      seen.add(key);
      return `${key}=${updates[key]}`;
    }
    return line;
  });

  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) {
      nextLines.push(`${key}=${value}`);
    }
  }

  return nextLines.join('\n');
}

async function main() {
  const envPath = path.resolve(process.cwd(), '.env');
  const existing = await fs.readFile(envPath, 'utf8');

  const rl = readline.createInterface({ input, output });
  let endpoint = '';
  let region = '';
  let bucketName = '';
  let keyId = '';
  let appKey = '';
  let isPublicStr = '';
  let publicBaseUrl = '';

  try {
    console.log('\n=== Tech Zen Pathshala — Backblaze B2 Setup ===');
    console.log('(Paste each value carefully and press Enter)\n');

    endpoint = normalizeEndpoint(
      await rl.question('1) B2 S3 Endpoint (e.g. https://s3.us-west-004.backblazeb2.com): ')
    );
    const guessedRegion = detectRegion(endpoint);
    const regionPrompt = guessedRegion
      ? `2) B2 Region [press Enter for ${guessedRegion}]: `
      : '2) B2 Region (e.g. us-west-004): ';
    region = cleanValue(await rl.question(regionPrompt)) || guessedRegion;
    bucketName = cleanValue(await rl.question('3) B2 Bucket Name: '));
    keyId = cleanValue(await rl.question('4) B2 Key ID (keyID): '));
    appKey = cleanValue(await rl.question('5) B2 Application Key (applicationKey): '));
    isPublicStr = cleanValue(await rl.question('6) Is Bucket Public? [press Enter for false]: ')) || 'false';
    if (isPublicStr.toLowerCase() === 'true' || isPublicStr === '1') {
      publicBaseUrl = cleanValue(await rl.question('7) Public Base URL (optional, press Enter to skip): '));
    }
  } finally {
    rl.close();
  }

  if (!endpoint || !region || !bucketName || !keyId || !appKey) {
    throw new Error('Endpoint, Region, Bucket Name, Key ID, and Application Key are all required.');
  }

  // Safe non-secret format diagnostics (never prints the actual keys!)
  console.log('\nChecking credential formats (secrets hidden)...');
  console.log(`   - Endpoint: ${endpoint}`);
  console.log(`   - Region:   ${region}`);
  console.log(`   - Bucket:   ${bucketName}`);
  console.log(`   - Key ID:   length=${keyId.length}, startsWith="${keyId.slice(0, 3)}"`);
  console.log(`   - App Key:  length=${appKey.length}, startsWith="${appKey.slice(0, 3)}"`);

  if (keyId.length <= 14) {
    console.warn('   WARNING: Key ID is very short — this looks like a Master Application Key, which does NOT work with Backblaze S3 API! Create a new key under App Keys -> Add a New Application Key.');
  }
  if (/^K\d{2}/i.test(keyId) && /^00\d/.test(appKey)) {
    console.warn('   WARNING: It looks like you swapped Key ID and Application Key! (keyID starts with "00...", applicationKey starts with "K00...").');
  }
  const keyCluster = keyId.match(/^00(\d)/)?.[1];
  const regionCluster = region.match(/-00(\d)$/)?.[1];
  if (keyCluster && regionCluster && keyCluster !== regionCluster) {
    console.warn(`   WARNING: Key ID cluster ("00${keyCluster}") does NOT match Endpoint region ("${region}"). Copy the exact S3 Endpoint shown on that bucket!`);
  }

  const isPublic = isPublicStr.toLowerCase() === 'true' || isPublicStr === '1';

  const client = new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId: keyId, secretAccessKey: appKey },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  const nonce = crypto.randomUUID();
  const testKey = `gallery/tzp-setup-test-${nonce}.txt`;
  const payload = Buffer.from(`TZP B2 setup check ${nonce}`, 'utf8');
  let uploaded = false;

  try {
    console.log(`\nTesting upload to bucket "${bucketName}" (${region})...`);
    await client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: testKey,
        Body: payload,
        ContentType: 'text/plain',
      })
    );
    uploaded = true;
    console.log('   OK -> upload succeeded.');

    const signedUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucketName, Key: testKey }),
      { expiresIn: 300 }
    );
    const res = await fetch(signedUrl);
    if (!res.ok) {
      throw new Error(`Presigned download failed with HTTP ${res.status} ${res.statusText}`);
    }
    const text = await res.text();
    if (text !== payload.toString('utf8')) {
      throw new Error('Downloaded content mismatch.');
    }
    console.log('   OK -> presigned download verified.');
  } finally {
    if (uploaded) {
      await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: testKey }));
      console.log('   OK -> cleaned up temporary test object.');
    }
  }

  const updated = upsertEnvKeys(existing, {
    STORAGE_DRIVER: 'b2',
    B2_ENDPOINT: endpoint,
    B2_REGION: region,
    B2_BUCKET_NAME: bucketName,
    B2_KEY_ID: keyId,
    B2_APPLICATION_KEY: appKey,
    B2_BUCKET_IS_PUBLIC: isPublic ? 'true' : 'false',
    B2_PUBLIC_BASE_URL: publicBaseUrl,
  });
  await fs.writeFile(envPath, updated, 'utf8');

  console.log(`\nPASS: Backblaze B2 verified and saved to backend/.env (bucket: ${bucketName}, public: ${isPublic}).`);
  console.log('Now tell the assistant: "B2 connected" so the backend server can restart with B2 active!');
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('\nSetup FAILED:', msg);
  if (/InvalidAccessKeyId|SignatureDoesNotMatch/i.test(msg)) {
    console.error('Hint: Check Key ID, Application Key, Endpoint, and Region.');
  } else if (/NoSuchBucket/i.test(msg)) {
    console.error('Hint: Check Bucket Name spelling and region match.');
  } else if (/AccessDenied|Unauthorized/i.test(msg)) {
    console.error('Hint: Application Key needs Read and Write access to this bucket.');
  }
  console.error('Nothing in backend/.env was changed.');
  process.exit(1);
});
