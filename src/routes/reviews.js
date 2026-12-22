
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/httpError.js';
import { HttpError } from '../utils/httpError.js';
import { publish } from '../utils/events.js';

const router = Router();

const reviewSchema = z.object({
  name: z.string().trim().min(2).max(60),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
  table: z.number().int().min(1).max(60).optional(),
});

// Public: show approved reviews only
router.get('/', (req, res) => {
  const reviews = db.collection('reviews')
    .filter((review) => review.status === 'approved')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const average = reviews.length
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : 0;

  res.json({
    reviews,
    average: Number(average.toFixed(1)),
    total: reviews.length,
  });
});

// Public: submit a review for admin approval
router.post(
  '/',
  validate(reviewSchema),
  asyncHandler(async (req, res) => {
    const review = {
      id: randomUUID(),
      name: req.body.name,
      rating: req.body.rating,
      comment: req.body.comment,
      table: req.body.table ?? null,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    await db.insert('reviews', review);
    publish('reviews');

    res.status(201).json({
      message: 'Review submitted for approval',
      review: {
        id: review.id,
        status: review.status,
      },
    });
  }),
);

export default router;
