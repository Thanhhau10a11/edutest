const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Question = sequelize.define('Question', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  exam_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: null
  },
  subject_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  topic: {
    type: DataTypes.STRING(150),
    allowNull: true,
    defaultValue: null
  },
  difficulty: {
    type: DataTypes.ENUM('nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao'),
    allowNull: false,
    defaultValue: 'thong_hieu'
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  image_url: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  question_type: {
    type: DataTypes.ENUM('single_choice', 'multiple_choice', 'true_false', 'short_answer'),
    defaultValue: 'single_choice'
  },
  correct_answer_text: {
    type: DataTypes.STRING(500),
    allowNull: true,
    defaultValue: null
  },
  points: {
    type: DataTypes.DECIMAL(4, 2),
    defaultValue: 1.00
  },
  order_index: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  explanation: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  explanation_image_url: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'questions',
  timestamps: true
});

module.exports = Question;
