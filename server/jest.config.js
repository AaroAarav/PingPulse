export default {
  testEnvironment: 'node',
  transform: {},
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/server.js',
    '!src/config/**',
  ],
  coverageThreshold: {
    global: {
      lines: 70,
      statements: 70,
    },
    './src/services/': {
      lines: 80,
      statements: 80,
    },
    './src/utils/': {
      lines: 80,
      statements: 80,
    },
    './src/middleware/': {
      lines: 80,
      statements: 80,
    },
  },
};
