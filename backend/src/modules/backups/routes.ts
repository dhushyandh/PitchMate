import express, {type Router} from 'express';
import {backupKeySchema, backupListSchema, backupPutSchema, type PersonalBackup} from '../backups/service.ts';
import {ApiError, parse} from '../../core/errors.ts';

export function createBackupsRouter(backup: PersonalBackup | null): Router {
  const router = express.Router();
  const personal = () => {
    if (!backup) throw new ApiError(503, 'Personal backup is not configured');
    return backup;
  };

  router.use(express.json({limit: '2mb'}));
  router.get('/', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await personal().list(res.locals.userId, parse(backupListSchema, req.query).after))
  );
  router.get('/:key', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await personal().read(res.locals.userId, parse(backupKeySchema, req.params.key)))
  );
  router.put('/:key', async (req, res) => {
    const p = parse(backupPutSchema, req.body);
    res
      .set('Cache-Control', 'no-store')
      .json(await personal().put(res.locals.userId, parse(backupKeySchema, req.params.key), p.record, p.expectedVersion));
  });

  return router;
}
