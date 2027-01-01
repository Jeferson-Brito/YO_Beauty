import type { Request, Response } from 'express';
import { asyncHandler } from '../lib/async-handler';
import { slugSchema } from '../schemas/catalog.schema';
import { reviewWriteSchema } from '../schemas/review.schema';
import { reviewService } from '../services/review.service';
import { guestOrderViewer } from '../lib/guest-orders';
import { z } from 'zod';

const reviewParamsSchema = slugSchema.extend({
  reviewId: z.string().trim().min(1),
});

export const listReviews = asyncHandler(async (req: Request, res: Response) => {
  const params = slugSchema.parse(req.params);
  res.json({ data: await reviewService.list(params.slug, req.user ?? guestOrderViewer(req)) });
});

export const saveReview = asyncHandler(async (req: Request, res: Response) => {
  const params = reviewParamsSchema.partial({ reviewId: true }).parse(req.params);
  const fields = req.is('multipart/form-data')
    ? { ...req.body, rating: Number(req.body.rating), keepPhotos: typeof req.body.keepPhotos === 'string' ? req.body.keepPhotos.split(',').filter(Boolean) : undefined }
    : req.body;
  const body = reviewWriteSchema.parse(fields);
  const review = await reviewService.save(params.slug, req.user ?? guestOrderViewer(req), body, (req.files ?? []).map(file => file.buffer), params.reviewId);
  res.status(200).json({ data: review });
});

export const removeReview = asyncHandler(async (req: Request, res: Response) => {
  const params = reviewParamsSchema.parse(req.params);
  await reviewService.remove(params.slug, params.reviewId, req.user ?? guestOrderViewer(req));
  res.status(204).send();
});
