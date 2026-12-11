import mongoose from 'mongoose';
import env from './env.js';
import logger from '../utils/logger.js';

export default async function connectDB() {
  await mongoose.connect(env.mongoUri);
  logger.info('Connected to MongoDB');
}
