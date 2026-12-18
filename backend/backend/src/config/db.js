const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');

/**
 * One codebase, two databases:
 *  - DATABASE_URL set  -> PostgreSQL (production / deployment)
 *  - otherwise         -> SQLite file on disk (zero-setup local development)
 * Both are real, persistent databases - nothing is kept in memory.
 */
function createSequelize() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const useSsl = String(process.env.DB_SSL).toLowerCase() === 'true';
    return new Sequelize(url, {
      dialect: 'postgres',
      logging: false,
      dialectOptions: useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    });
  }

  const storage =
    process.env.SQLITE_PATH || path.join(__dirname, '..', '..', 'data', 'knowledge-base.sqlite');
  fs.mkdirSync(path.dirname(storage), { recursive: true });
  return new Sequelize({ dialect: 'sqlite', storage, logging: false });
}

module.exports = createSequelize();
