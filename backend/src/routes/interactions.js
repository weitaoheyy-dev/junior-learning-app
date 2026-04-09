const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 创建交互记录
router.post('/', (req, res) => {
  try {
    const { sessionId, userId, kpId, studentInput, aiResponse, isCorrect, chainBreak, tokenConsume } = req.body;
    
    // 基本验证
    if (!sessionId || !userId || !kpId) {
      return res.status(400).json({
        success: false,
        message: '会话ID、用户ID和知识点ID不能为空'
      });
    }
    
    // 验证会话是否存在
    const session = db.prepare('SELECT * FROM session WHERE session_id = ?').get(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    // 验证用户是否存在
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 验证知识点是否存在
    const kp = db.prepare('SELECT * FROM knowledge_point WHERE kp_id = ?').get(kpId);
    if (!kp) {
      return res.status(404).json({
        success: false,
        message: '知识点不存在'
      });
    }
    
    // 插入交互记录
    const insertInteraction = db.prepare(`
      INSERT INTO interaction_record 
      (session_id, user_id, kp_id, student_input, ai_response, is_correct, chain_break, ability_zone, token_consume)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    // 确定当前能力区间（基于历史数据）
    const assessment = db.prepare(`
      SELECT ability_zone FROM ability_assessment 
      WHERE user_id = ? AND kp_id = ?
    `).get(userId, kpId);
    
    const abilityZone = assessment ? assessment.ability_zone : 'comfort';
    
    const result = insertInteraction.run(
      sessionId,
      userId,
      kpId,
      studentInput || '',
      aiResponse || '',
      isCorrect ? 1 : 0,
      chainBreak ? 1 : 0,
      abilityZone,
      tokenConsume || 0
    );
    
    res.json({
      success: true,
      message: '交互记录创建成功',
      data: {
        recordId: result.lastInsertRowid,
        sessionId,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建交互记录失败',
      error: error.message
    });
  }
});

// 获取特定会话的交互记录
router.get('/session/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    
    // 验证会话是否存在
    const session = db.prepare('SELECT * FROM session WHERE session_id = ?').get(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    const interactions = db.prepare(`
      SELECT ir.*, kp.kp_name, kp.chapter
      FROM interaction_record ir
      JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.session_id = ?
      ORDER BY ir.create_time ASC
    `).all(sessionId);
    
    res.json({
      success: true,
      data: interactions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取交互记录失败',
      error: error.message
    });
  }
});

// 获取用户的交互记录
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 验证用户是否存在
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    const interactions = db.prepare(`
      SELECT ir.*, s.question_content, kp.kp_name, kp.chapter
      FROM interaction_record ir
      JOIN session s ON ir.session_id = s.session_id
      JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.user_id = ?
      ORDER BY ir.create_time DESC
    `).all(userId);
    
    res.json({
      success: true,
      data: interactions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户交互记录失败',
      error: error.message
    });
  }
});

// 获取交互记录统计
router.get('/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 验证用户是否存在
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    const stats = db.prepare(`
      SELECT 
        COUNT(*) as total_interactions,
        SUM(is_correct) as correct_interactions,
        AVG(CASE WHEN is_correct = 1 THEN 1.0 ELSE 0 END) * 100 as accuracy_rate,
        SUM(chain_break) as total_chain_breaks,
        AVG(token_consume) as avg_token_consumption
      FROM interaction_record
      WHERE user_id = ?
    `).get(userId);
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取交互统计失败',
      error: error.message
    });
  }
});

// 清除特定会话的交互记录
router.delete('/session/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    
    // 验证会话是否存在
    const session = db.prepare('SELECT * FROM session WHERE session_id = ?').get(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    const result = db.prepare('DELETE FROM interaction_record WHERE session_id = ?').run(sessionId);
    
    res.json({
      success: true,
      message: `已删除 ${result.changes} 条交互记录`,
      data: {
        deletedCount: result.changes
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除交互记录失败',
      error: error.message
    });
  }
});

module.exports = router;