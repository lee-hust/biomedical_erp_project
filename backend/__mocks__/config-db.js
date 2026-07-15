// Mock pool that stands in for config/db.ts during Jest runs.
// Any require('../config/db') from route files is redirected here via
// jest.config.js `moduleNameMapper`, so no real Postgres connection opens.
module.exports = {
  query: jest.fn(),
  connect: jest.fn(),
};
