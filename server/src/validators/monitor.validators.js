import { body, query } from 'express-validator';

const allowedIntervals = [1, 5, 10, 30, 60];
const allowedStatuses = ['up', 'down', 'unknown', 'paused'];
const allowedRanges = ['24h', '7d', '30d'];
const allowedViews = ['chart', 'list'];

const urlValidator = body('url')
  .isString().withMessage('URL must start with http:// or https://').bail()
  .trim()
  .isLength({ max: 2048 }).withMessage('URL must be 2048 characters or fewer').bail()
  .custom((value) => {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error('URL must start with http:// or https://');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('URL must start with http:// or https://');
    }

    if (parsed.username || parsed.password) {
      throw new Error('URL must not contain credentials');
    }

    return true;
  });

export const monitorBodyValidators = [
  body('name')
    .isString().withMessage('Name must be 1-60 characters').bail()
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('Name must be 1-60 characters'),
  urlValidator,
  body('intervalMinutes')
    .optional()
    .custom((value) => Number.isInteger(value) && allowedIntervals.includes(value))
    .withMessage('Interval must be one of 1, 5, 10, 30, 60'),
];

export const listMonitorsValidators = [
  query('status')
    .optional()
    .isString().withMessage('status must be one of up, down, unknown, paused').bail()
    .isIn(allowedStatuses)
    .withMessage('status must be one of up, down, unknown, paused'),
];

const rangeValidator = query('range')
  .optional()
  .isString().withMessage('range must be one of 24h, 7d, 30d').bail()
  .isIn(allowedRanges)
  .withMessage('range must be one of 24h, 7d, 30d');

export const statsValidators = [rangeValidator];

export const resultsValidators = [
  rangeValidator,
  query('view')
    .optional()
    .isString().withMessage('view must be chart or list').bail()
    .isIn(allowedViews)
    .withMessage('view must be chart or list'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be 1 or more'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];
