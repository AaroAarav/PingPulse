import { body } from 'express-validator';

const emailMessage = 'Enter a valid email address';

const emailValidator = body('email')
  .isString().withMessage(emailMessage).bail()
  .trim()
  .isEmail().withMessage(emailMessage).bail()
  .isLength({ max: 254 }).withMessage(emailMessage)
  .customSanitizer((email) => email.toLowerCase());

export const registerValidators = [
  body('name')
    .isString().withMessage('Name must be 1-50 characters').bail()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Name must be 1-50 characters'),
  emailValidator,
  body('password')
    .isString().withMessage('Password must be 8-72 characters').bail()
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8-72 characters'),
];

export const loginValidators = [
  emailValidator,
  body('password')
    .isString().withMessage('Password is required').bail()
    .notEmpty()
    .withMessage('Password is required'),
];
