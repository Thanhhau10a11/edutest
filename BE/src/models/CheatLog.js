const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CheatLog = sequelize.define('CheatLog', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  exam_id: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  class_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  student_id: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  event_type: {
    type: DataTypes.STRING(60),
    allowNull: false,
    defaultValue: 'tab_switch'
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'cheat_logs',
  timestamps: true
});

module.exports = CheatLog;
