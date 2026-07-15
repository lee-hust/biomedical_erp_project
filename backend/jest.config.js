module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/__tests__/**/*.test.js'],
  moduleNameMapper: {
    '^\\.\\./config/db$': '<rootDir>/__mocks__/config-db.js',
  },
  clearMocks: true,
  verbose: true,
};
