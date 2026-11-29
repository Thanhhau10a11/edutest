const express = require('express');
const router = express.Router();
const { chatAI, explainQuestionAI, generateStudyRoadmapAI } = require('../controllers/chat.controller');
const authenticate = require('../middlewares/auth.middleware');

// POST /api/v1/chat, /api/v1/chat/ai & /api/v1/chat/message
router.post('/', chatAI);
router.post('/ai', chatAI);
router.post('/message', chatAI);

// POST /api/v1/chat/explain-question - AI giải thích đáp án 3 chế độ (ngắn / chi tiết / từng bước)
router.post('/explain-question', explainQuestionAI);

// POST /api/v1/chat/study-roadmap - AI phân tích lỗ hổng & lộ trình ôn tập cá nhân hóa
router.post('/study-roadmap', authenticate, generateStudyRoadmapAI);

module.exports = router;

