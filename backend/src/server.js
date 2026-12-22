const config = require('./config');
const DatabaseConnectionManager = require('./patterns/singleton/DatabaseConnectionManager');
const { createApp } = require('./app');
const { seedIfEmpty } = require('./database/seed');
const { startEventChecker } = require('./jobs/eventChecker');

// 1) First access => the Singleton is created (all later calls reuse it).
DatabaseConnectionManager.getInstance();
seedIfEmpty();

createApp().listen(config.port, () => {
  console.log(`Bank API listening on http://localhost:${config.port}`);
  startEventChecker();
});
