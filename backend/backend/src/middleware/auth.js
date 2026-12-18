const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { HttpError, asyncHandler } = require('../utils/httpError');

/**
 * authenticate  - verifies the JWT and loads the user FROM THE DATABASE,
 *                 so the role is never trusted from the token alone.
 * authorize     - role based access control (RBAC) for a route.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  const user = await User.findByPk(payload.id);
  if (!user) throw new HttpError(401, 'Account no longer exists');
  req.user = user;
  next();
});

const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, `Access denied: requires role ${roles.join(' or ')}`));
    }
    next();
  };

module.exports = { authenticate, authorize };
