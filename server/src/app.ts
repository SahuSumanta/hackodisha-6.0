import cors from 'cors';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import * as adaption from './adaptionClient';
import { MAX_BYTES, validateUpload } from './validate';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const FORMATS = ['csv', 'json', 'jsonl'] as const;

type Handler = (req: Request, res: Response) => Promise<void>;
const wrap = (fn: Handler): RequestHandler => (req, res, next) => {
  fn(req, res).catch(next);
};

export function createApp(opts: { frontendOrigin: string }) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: opts.frontendOrigin }));
  app.use(express.json({ limit: '10kb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }));

  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post(
    '/api/datasets',
    upload.single('file'),
    wrap(async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded.' });
        return;
      }
      const check = validateUpload(req.file.originalname, req.file.buffer);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const { datasetId } = await adaption.uploadDataset(req.file.buffer, req.file.originalname);
      res.json({ datasetId, columns: check.columns, rowCount: check.rowCount });
    }),
  );

  app.param('id', (req, res, next, id) => {
    if (!ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid dataset id.' });
      return;
    }
    next();
  });

  app.post(
    '/api/datasets/:id/run',
    wrap(async (req, res) => {
      const { prompt, completion } = (req.body ?? {}) as { prompt?: unknown; completion?: unknown };
      if (typeof prompt !== 'string' || prompt.trim() === '' || prompt.length > 200) {
        res.status(400).json({ error: 'Choose the prompt column.' });
        return;
      }
      if (completion !== undefined && (typeof completion !== 'string' || completion.length > 200)) {
        res.status(400).json({ error: 'Invalid completion column.' });
        return;
      }
      const mapping = completion ? { prompt, completion } : { prompt };
      const run = await adaption.startRun(req.params.id, mapping);
      res.status(202).json(run);
    }),
  );

  app.get(
    '/api/datasets/:id/status',
    wrap(async (req, res) => {
      res.json(await adaption.getStatus(req.params.id));
    }),
  );

  app.get(
    '/api/datasets/:id/evaluation',
    wrap(async (req, res) => {
      res.json(await adaption.getEvaluation(req.params.id));
    }),
  );

  app.get(
    '/api/datasets/:id/download',
    wrap(async (req, res) => {
      const requested = String(req.query.format ?? 'jsonl');
      const format = (FORMATS as readonly string[]).includes(requested) ? (requested as (typeof FORMATS)[number]) : 'jsonl';
      const data = await adaption.downloadResult(req.params.id, format);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="tunekit-${req.params.id}.${format}"`);
      res.send(data);
    }),
  );

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File too large: the limit is 2 MB.' : 'Upload failed.' });
      return;
    }
    if (err instanceof adaption.AdaptionError) {
      if (err.status === 404) res.status(404).json({ error: 'Dataset not found.' });
      else if (err.status === 504) res.status(504).json({ error: 'Adaption is taking too long to import the file. Please try again.' });
      else if (err.status === 429) res.status(429).json({ error: 'Adaption is rate limiting requests. Try again shortly.' });
      else res.status(502).json({ error: 'The Adaption service returned an error. Please try again.' });
      return;
    }
    console.error('Unhandled error:', err instanceof Error ? err.message : 'unknown');
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}
