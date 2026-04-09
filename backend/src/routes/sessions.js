const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 状态流转顺序：pending → pre_check → reverse_deduction → forward_deduction → model_summary → finished
const VALID_STEPS = ['pending', 'pre_check', 'reverse_deduction', 'forward_deduction', 'model_summary', 'finished'];

// 创建新会话
router.post('/', (req, res) => {
  try {
    const { userId, questionContent, kpId } = req.body;
    
    // 验证必填字段
    if (!userId || !questionContent) {
      return res.status(400).json({
        success: false,
        message: 'userId 和 questionContent 不能为空'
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
    
    // 如果提供了 kpId，验证知识点是否存在
    if (kpId) {
      const kp = db.prepare('SELECT * FROM knowledge_point WHERE kp_id = ?').get(kpId);
      if (!kp) {
        return res.status(404).json({
          success: false,
          message: '知识点不存在'
        });
      }
    }
    
    // 插入新会话
    const insertSession = db.prepare(`
      INSERT INTO session (user_id, question_content, kp_id, current_step, create_time, update_time)
      VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `);
    
    const result = insertSession.run(userId, questionContent, kpId || null);
    
    res.json({
      success: true,
      message: '会话创建成功',
      data: {
        sessionId: result.lastInsertRowid,
        userId,
        questionContent,
        kpId,
        currentStep: 'pending',
        createTime: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error creating session:', error);
    res.status(500).json({
      success: false,
      message: '创建会话失败',
      error: error.message
    });
  }
});

// 获取会话详情
router.get('/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    
    const session = db.prepare(`
      SELECT s.*, u.student_name, kp.kp_name, kp.chapter
      FROM session s
      LEFT JOIN user_info u ON s.user_id = u.user_id
      LEFT JOIN knowledge_point kp ON s.kp_id = kp.kp_id
      WHERE s.session_id = ?
    `).get(sessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    res.json({
      success: true,
      data: session
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取会话失败',
      error: error.message
    });
  }
});

// 获取用户的所有会话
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
    
    const sessions = db.prepare(`
      SELECT s.*, kp.kp_name, kp.chapter
      FROM session s
      LEFT JOIN knowledge_point kp ON s.kp_id = kp.kp_id
      WHERE s.user_id = ?
      ORDER BY s.create_time DESC
    `).all(userId);
    
    res.json({
      success: true,
      data: sessions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户会话失败',
      error: error.message
    });
  }
});

// 更新会话步骤（硬锁状态流转）
router.put('/:sessionId/step/:step', (req, res) => {
  try {
    const { sessionId, step } = req.params;
    
    // 验证步骤是否有效
    if (!VALID_STEPS.includes(step)) {
      return res.status(400).json({
        success: false,
        message: `无效的步骤类型，有效值: ${VALID_STEPS.join(', ')}`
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
    
    // 检查状态流转硬锁
    const currentStepIndex = VALID_STEPS.indexOf(session.current_step);
    const targetStepIndex = VALID_STEPS.indexOf(step);
    
    if (targetStepIndex !== currentStepIndex + 1) {
      return res.status(403).json({
        success: false,
        message: `无法从状态 "${session.current_step}" 直接跳转到 "${step}"`,
        currentStep: session.current_step,
        requiredNextStep: VALID_STEPS[currentStepIndex + 1] || 'finished'
      });
    }
    
    // 更新会话步骤
    const updateSession = db.prepare(`
      UPDATE session 
      SET current_step = ?, update_time = CURRENT_TIMESTAMP
      WHERE session_id = ?
    `);
    
    updateSession.run(step, sessionId);
    
    res.json({
      success: true,
      message: `会话步骤已更新为: ${step}`,
      data: {
        sessionId,
        previousStep: session.current_step,
        currentStep: step,
        updateTime: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error updating session step:', error);
    res.status(500).json({
      success: false,
      message: '更新会话步骤失败',
      error: error.message
    });
  }
});

// 强制结束会话
router.put('/:sessionId/finish', (req, res) => {
  try {
    const { sessionId } = req.params;
    const { summary } = req.body;
    
    // 验证会话是否存在
    const session = db.prepare('SELECT * FROM session WHERE session_id = ?').get(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    // 更新会话为完成状态
    const updateSession = db.prepare(`
      UPDATE session 
      SET current_step = 'finished', update_time = CURRENT_TIMESTAMP
      WHERE session_id = ?
    `);
    
    updateSession.run(sessionId);
    
    // 如果有总结内容，保存到交互记录
    if (summary) {
      const insertInteraction = db.prepare(`
        INSERT INTO interaction_record 
        (session_id, user_id, kp_id, ai_response, create_time)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      `);
      
      insertInteraction.run(
        sessionId,
        session.user_id,
        session.kp_id,
        `【学习总结】${summary}`
      );
    }
    
    res.json({
      success: true,
      message: '会话已结束',
      data: {
        sessionId,
        status: 'finished',
        summary
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '结束会话失败',
      error: error.message
    });
  }
});

module.exports = router;
