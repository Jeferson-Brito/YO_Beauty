import { randomBytes } from 'node:crypto';
import { env } from '../config/env';
import { hashSessionToken } from '../lib/password';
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

const helpfulCookie = env.NODE_ENV === 'production' ? '__Host-yb_helpful' : 'yb_helpful';

function helpfulToken(req: Request) {
  const value = req.cookies?.[helpfulCookie];
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
}

function helpfulViewer(req: Request, token = helpfulToken(req)) {
  if (req.user) return 'user:' + req.user.id;
  return token ? 'browser:' + hashSessionToken(token) : undefined;
}

export const listReviews = asyncHandler(async (req: Request, res: Response) => {
  const params = slugSchema.parse(req.params);
  res.json({ data: await reviewService.list(params.slug, req.user ?? guestOrderViewer(req), helpfulViewer(req)) });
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

export const voteReview = asyncHandler(async (req: Request, res: Response) => {
  const { slug, reviewId } = reviewParamsSchema.parse(req.params);
  const { helpful } = z.object({ helpful: z.boolean() }).parse(req.body);
  const existingKey = helpfulViewer(req);
  const token = existingKey ? undefined : randomBytes(32).toString('hex');
  const voterKey = existingKey ?? helpfulViewer(req, token)!;
  await reviewService.setHelpful(slug, reviewId, voterKey, helpful, req.user ?? guestOrderViewer(req));
  if (token) {
    res.cookie(helpfulCookie, token, { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', path: '/', maxAge: 365 * 86400000 });
  }
  res.status(204).send();
});
