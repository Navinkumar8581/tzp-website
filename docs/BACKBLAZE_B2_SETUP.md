# Backblaze B2 S3-Compatible Storage Setup

All uploaded media (Gallery images, Logo, Hero image, Library PDF/PPT/PPTX files) use **Backblaze B2** via the AWS SDK v3 S3-compatible client (`backend/src/services/storageService.ts`). Only **metadata and `object_key`** are saved in MySQL — no binary blobs in the database.

---

## Logical Prefixes Inside Bucket
- `branding/` — Official TZP logo
- `hero/` — Homepage hero image
- `gallery/` — Gallery images (publicly visible only when MySQL `status = 'published'`)
- `library/school/` — School Notes PDF/PPT/PPTX
- `library/computer/` — Computer Learning PDF/PPT/PPTX

---

## Step-by-Step Setup
1. Log in to Backblaze B2 and create a bucket (e.g., `tzp-official-media`).
   - Recommended: Keep bucket **Private** and let the backend generate short-lived pre-signed URLs (`B2_BUCKET_IS_PUBLIC=false`), **OR** configure a public bucket / Cloudflare CDN URL (`B2_BUCKET_IS_PUBLIC=true` + `B2_PUBLIC_BASE_URL`).
2. Note your bucket's **S3 Endpoint** (e.g. `https://s3.us-west-004.backblazeb2.com`) and **Region** (`us-west-004`).
3. Create an **Application Key** scoped strictly to that single bucket with `Read and Write` permissions (never use Master Key!).
4. Set these variables in `backend/.env` (**NEVER** in frontend `.env`!):
   ```env
   STORAGE_DRIVER=b2
   B2_ENDPOINT=https://s3.us-west-004.backblazeb2.com
   B2_REGION=us-west-004
   B2_BUCKET_NAME=tzp-official-media
   B2_KEY_ID=your-key-id
   B2_APPLICATION_KEY=your-application-key
   B2_BUCKET_IS_PUBLIC=false
   B2_PUBLIC_BASE_URL=
   B2_PRESIGNED_URL_TTL_SECONDS=900
   ```
5. Run the built-in connectivity test from the `backend/` folder (never prints your keys; uploads a tiny file, verifies download, then deletes it):
   ```powershell
   npm.cmd run storage:test
   ```
   Wait until you see `PASS: Backblaze B2 upload, presigned download, and delete all succeeded!`, then restart the backend server.
6. Configure Bucket CORS if previewing PDFs directly from Firebase Hosting:
   - Allowed Origin: `https://your-tzp-domain.web.app`
   - Allowed Methods: `GET`, `HEAD`
   - Allowed Headers: `*`
   - Expose Headers: `Content-Length`, `Content-Type`, `ETag`

---

## Private Bucket Support (Recommended)
- **Logo & Hero images:** Saved permanently as `/api/v1/public/media/:id` when `B2_BUCKET_IS_PUBLIC=false`, which redirects to a fresh short-lived signed URL so images never break after expiry.
- **Gallery & Library:** Backend signs fresh URLs on demand (`B2_PRESIGNED_URL_TTL_SECONDS`).

## Consistency & Error Recovery
- On upload: Object is uploaded to B2 first, then MySQL rows are inserted in a transaction. If MySQL fails, the backend automatically deletes the newly uploaded object from B2.
- On delete: MySQL rows are deleted first, then the B2 object is deleted. If B2 delete fails, an error log (`[B2_DELETE_RECOVERY_NEEDED]`) and failed `activity_logs` entry are recorded so an administrator can clean up the orphaned key.
