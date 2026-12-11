import { afterAll, afterEach, beforeAll, jest } from '@jest/globals';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import nock from 'nock';
import CheckResult from '../src/models/CheckResult.js';
import Monitor from '../src/models/Monitor.js';
import User from '../src/models/User.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.CHECK_RETRY_DELAY_MS = '0';
process.env.CHECK_TIMEOUT_MS = '300';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.GENERAL_RATE_LIMIT_MAX = '10000';

jest.setTimeout(60000);

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri('pingpulse-test'));

  await Promise.all([User.init(), Monitor.init(), CheckResult.init()]);
  await Promise.all(
    mongoose.modelNames()
      .filter((name) => (
        name !== User.modelName
        && name !== Monitor.modelName
        && name !== CheckResult.modelName
      ))
      .map((name) => mongoose.model(name).init()),
  );

  nock.disableNetConnect();
  nock.enableNetConnect(/^(localhost|127\.0\.0\.1)(:\d+)?$/);
});

afterEach(async () => {
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).deleteMany({})),
  );
  nock.cleanAll();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});
