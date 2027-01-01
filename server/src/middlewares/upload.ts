import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from '../lib/errors';

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
});

export function uploadImage(req: Request, res: Response, next: NextFunction): void {
  parser.single('file')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
    if (code === 'LIMIT_FILE_SIZE') {
      next(new AppError(413, 'A imagem deve ter no máximo 4 MB.', 'FILE_TOO_LARGE'));
      return;
    }
    next(new AppError(422, 'Não foi possível ler a imagem enviada.', 'INVALID_IMAGE'));
  });
}

const reviewPhotoParser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 3, fields: 3, parts: 7 },
});

export function uploadReviewPhotos(req: Request, res: Response, next: NextFunction): void {
  if (!req.is('multipart/form-data')) { next(); return; }
  reviewPhotoParser.array('photos', 3)(req, res, (error: unknown) => {
    if (!error) { next(); return; }
    const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : '';
    next(code === 'LIMIT_FILE_SIZE'
      ? new AppError(413, 'Cada foto deve ter no máximo 4 MB.', 'FILE_TOO_LARGE')
      : new AppError(422, 'Envie até três fotos por avaliação.', 'INVALID_REVIEW_PHOTOS'));
  });
}
