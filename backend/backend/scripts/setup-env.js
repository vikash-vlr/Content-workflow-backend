// Creates .env from .env.example (only if missing) with a random JWT secret.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const target = path.join(root, '.env');
if (fs.existsSync(target)) {
  console.log('.env already exists - left untouched');
} else {
  const text = fs
    .readFileSync(path.join(root, '.env.example'), 'utf8')
    .replace('change-me-to-a-long-random-string', crypto.randomBytes(32).toString('hex'));
  fs.writeFileSync(target, text);
  console.log('Created .env with a generated JWT_SECRET');
}
