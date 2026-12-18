const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];

const Article = sequelize.define(
  'Article',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    title: { type: DataTypes.STRING(200), allowNull: false },
    content: { type: DataTypes.TEXT, allowNull: false },
    // Every article starts as PENDING. Only an ADMIN review can change it.
    status: { type: DataTypes.ENUM(...STATUSES), allowNull: false, defaultValue: 'PENDING' },
    rejectionReason: { type: DataTypes.STRING(500), allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    publishedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'articles' }
);

Article.STATUSES = STATUSES;
module.exports = Article;
