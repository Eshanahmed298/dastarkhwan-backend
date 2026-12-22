import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { requireStaff } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { overview } from '../services/orderService.js';
import { asyncHandler } from '../utils/httpError.js';
import { hashPin } from '../utils/pin.js';
import { publish } from '../utils/events.js';
import { staffSettings } from '../utils/settings.js';

const router = Router();
router.use(requireStaff);

const settingsSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    tables: z.number().int().min(1).max(60),
    tax: z.number().min(0).max(30),
    requireApproval: z.boolean(),
    publicUrl: z.union([z.literal(''), z.string().trim().url().max(300)]),
    pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits'),
  })
  .partial();

const reviewStatusSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

router.get('/stats/overview', (req, res) => res.json(overview()));

router.get('/settings', (req, res) => res.json(staffSettings(db.doc('settings'))));

router.put(
  '/settings',
  validate(settingsSchema),
  asyncHandler(async (req, res) => {
    const { pin, ...rest } = req.body;
    const settings = await db.transaction((data) => {
      Object.assign(data.settings, rest);
      if (pin) data.settings.pinHash = hashPin(pin);
      return data.settings;
    });
    publish('settings');
    publish('menu');
    res.json(staffSettings(settings));
  }),
);

/* Customer reviews: admin can view all reviews */
router.get('/reviews', (req, res) => {
  const reviews = db.collection('reviews').sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  );

  res.json({ reviews });
});

/* Approve or reject a customer review */
router.patch(
  '/reviews/:id',
  validate(reviewStatusSchema),
  asyncHandler(async (req, res) => {
    const review = db.findById('reviews', req.params.id);

    if (!review) {
      return res.status(404).json({
        error: { message: 'Review not found' },
      });
    }

    const updated = await db.update('reviews', req.params.id, {
      status: req.body.status,
    });

    publish('reviews');
    res.json({ review: updated });
  }),
);

/* Delete a customer review */
router.delete(
  '/reviews/:id',
  asyncHandler(async (req, res) => {
    const review = db.findById('reviews', req.params.id);

    if (!review) {
      return res.status(404).json({
        error: { message: 'Review not found' },
      });
    }

    await db.remove('reviews', req.params.id);
    publish('reviews');
    res.status(204).end();
  }),
);
/* Contact messages: admin can view all messages */
router.get('/messages', (req, res) => {
  const messages = db.collection('messages').sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  );

  res.json({ messages });
});

/* Mark a contact message as read */
router.patch(
  '/messages/:id/read',
  asyncHandler(async (req, res) => {
    const message = db.findById('messages', req.params.id);

    if (!message) {
      return res.status(404).json({
        error: { message: 'Message not found' },
      });
    }

    const updated = await db.update('messages', req.params.id, {
      status: 'read',
    });

    publish('messages');
    res.json({ message: updated });
  }),
);
/* Delete a contact message */
router.delete(
  '/messages/:id',
  asyncHandler(async (req, res) => {
    const message = db.findById('messages', req.params.id);

    if (!message) {
      return res.status(404).json({
        error: { message: 'Message not found' },
      });
    }

    await db.remove('messages', req.params.id);
    publish('messages');
    res.status(204).end();
  }),
);
/** Wipe everything and load the demo menu again. */
router.post(
  '/reset',
  asyncHandler(async (req, res) => {
    await db.reset();
    ['menu', 'orders', 'calls', 'reviews', 'settings', 'messages'].forEach(publish);
    res.status(204).end();
  }),
);

export default router;