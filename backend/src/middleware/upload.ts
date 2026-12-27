import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

const DOC_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
const DOC_EXTENSIONS = new Set(['.pdf', '.ppt', '.pptx']);

export const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = IMAGE_MIME_TYPES.has(file.mimetype) || file.mimetype === 'application/octet-stream';
    if (!mimeOk || !IMAGE_EXTENSIONS.has(ext)) {
      cb(
        new AppError(
          400,
          'Only JPG, PNG, WebP, or GIF image files are allowed.',
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});

export const uploadDocumentMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_DOC_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = DOC_MIME_TYPES.has(file.mimetype) || file.mimetype === 'application/octet-stream';
    if (!mimeOk || !DOC_EXTENSIONS.has(ext)) {
      cb(
        new AppError(
          400,
          'Only PDF, PPT, or PPTX study material files are allowed.',
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});
