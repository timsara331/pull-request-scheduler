import { Router } from 'express';
import { listPrs } from '../../github/prs.js';
import { getPrDetail } from '../../github/review.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const prs = await listPrs();
    res.json(prs);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

router.get('/:owner/:repo/:number', async (req, res) => {
  const { owner, repo, number } = req.params;
  const prNumber = parseInt(number ?? '', 10);
  if (isNaN(prNumber)) {
    res.status(400).json({ error: 'Invalid PR number' });
    return;
  }
  try {
    const detail = await getPrDetail(owner!, repo!, prNumber);
    res.json(detail);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: message });
  }
});

export default router;
