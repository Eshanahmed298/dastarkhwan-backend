
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '../db/index.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/httpError.js';
import { publish } from '../utils/events.js';

const router = Router();

const messageSchema = z.object({
  firstName: z.string().trim().min(2).max(60),
  lastName: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(120),
  phone: z.string().trim().min(7).max(25),
  subject: z.string().trim().min(2).max(100),
  message: z.string().trim().min(5).max(2000),
});

router.post(
  '/',
  validate(messageSchema),
  asyncHandler(async (req, res) => {
    const newMessage = {
      id: randomUUID(),
      ...req.body,
      status: 'unread',
      createdAt: new Date().toISOString(),
    };

    await db.insert('messages', newMessage);
    publish('messages');

    res.status(201).json({
      message: 'Your message has been sent successfully.',
    });
  }),
);

export default router;
