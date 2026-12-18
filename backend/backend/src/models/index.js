const sequelize = require('../config/db');
const User = require('./User');
const Article = require('./Article');

// A contributor writes many articles; an admin reviews many articles.
User.hasMany(Article, { foreignKey: 'authorId', as: 'articles' });
Article.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
Article.belongsTo(User, { foreignKey: 'reviewedById', as: 'reviewedBy' });

module.exports = { sequelize, User, Article };
