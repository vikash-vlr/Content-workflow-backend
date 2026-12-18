const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const ROLES = ['CONTRIBUTOR', 'ADMIN'];

const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(80), allowNull: false },
    email: { type: DataTypes.STRING(160), allowNull: false, unique: true },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.ENUM(...ROLES), allowNull: false, defaultValue: 'CONTRIBUTOR' },
  },
  { tableName: 'users' }
);

User.ROLES = ROLES;
module.exports = User;
