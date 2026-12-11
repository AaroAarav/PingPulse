import express from 'express';
import {
  checkNow,
  create,
  getById,
  getResults,
  getStats,
  list,
  remove,
  toggle,
  update,
} from '../controllers/monitor.controller.js';
import auth from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import {
  listMonitorsValidators,
  monitorBodyValidators,
  resultsValidators,
  statsValidators,
} from '../validators/monitor.validators.js';

const router = express.Router();

router.use(auth);

router.post('/', monitorBodyValidators, validate, create);
router.get('/', listMonitorsValidators, validate, list);
router.get('/:id/results', resultsValidators, validate, getResults);
router.get('/:id/stats', statsValidators, validate, getStats);
router.get('/:id', getById);
router.put('/:id', monitorBodyValidators, validate, update);
router.delete('/:id', remove);
router.patch('/:id/toggle', toggle);
router.post('/:id/check', checkNow);

export default router;
