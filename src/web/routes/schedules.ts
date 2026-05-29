import { Router } from 'express';
import { z } from 'zod';
import {
  listSchedules,
  createSchedule,
  cancelSchedule,
  getSchedule,
} from '../../scheduler/store.js';

const router = Router();

const CreateScheduleSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  prNumber: z.number().int().positive(),
  mergeAt: z.string().datetime(),
  mergeMethod: z.enum(['merge', 'squash', 'rebase']).optional(),
  minApprovals: z.number().int().min(0).optional(),
  requireAllChecks: z.boolean().optional(),
});

router.get('/', (_req, res) => {
  const schedules = listSchedules();
  res.json(schedules);
});

router.get('/:id', (req, res) => {
  const schedule = getSchedule(req.params['id']!);
  if (!schedule) {
    res.status(404).json({ error: 'Schedule not found' });
    return;
  }
  res.json(schedule);
});

router.post('/', (req, res) => {
  const parsed = CreateScheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const mergeAtDate = new Date(parsed.data.mergeAt);
  if (mergeAtDate <= new Date()) {
    res.status(400).json({ error: 'mergeAt must be in the future' });
    return;
  }

  const schedule = createSchedule(parsed.data);
  res.status(201).json(schedule);
});

router.delete('/:id', (req, res) => {
  const cancelled = cancelSchedule(req.params['id']!);
  if (!cancelled) {
    res.status(404).json({ error: 'Schedule not found or already completed/cancelled' });
    return;
  }
  res.json({ success: true });
});

export default router;
