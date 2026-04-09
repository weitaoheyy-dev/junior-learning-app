const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 变式题生成路由

// 为题目生成变式题
router.post('/generate', (req, res) => {
  try {
    const { originalSessionId, userId, kpId, variantType = 'parameter' } = req.body;
    
    if (!originalSessionId || !userId) {
      return res.status(400).json({
        success: false,
        message: '原会话ID和用户ID不能为空'
      });
    }
    
    // 获取原题目信息
    const session = db.prepare(`
      SELECT s.*, kp.kp_name, kp.chapter
      FROM session s
      LEFT JOIN knowledge_point kp ON s.kp_id = kp.kp_id
      WHERE s.session_id = ?
    `).get(originalSessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '原会话不存在'
      });
    }
    
    // 获取用户的最近发展区
    const assessment = db.prepare(`
      SELECT * FROM ability_assessment
      WHERE user_id = ? AND kp_id = ?
    `).get(userId, session.kp_id);
    
    const abilityZone = assessment ? assessment.ability_zone : 'zpd';
    
    // 生成变式题（基于简单规则）
    let variantQuestion = '';
    let difficultyLevel = 'medium';
    
    // 根据变式类型和能力区间生成变式
    if (variantType === 'parameter') {
      // 参数变化：修改题目中的数字或角度
      variantQuestion = generateParameterVariant(session.question_content, abilityZone);
    } else if (variantType === 'condition') {
      // 条件变化：修改题目的已知条件
      variantQuestion = generateConditionVariant(session.question_content, abilityZone);
    } else if (variantType === 'structure') {
      // 结构变化：保持知识点不变，改变图形结构
      variantQuestion = generateStructureVariant(session.question_content, abilityZone);
    } else {
      variantQuestion = generateParameterVariant(session.question_content, abilityZone);
    }
    
    // 根据能力区间调整难度
    if (abilityZone === 'comfort') {
      difficultyLevel = 'hard';
    } else if (abilityZone === 'panic') {
      difficultyLevel = 'easy';
    } else {
      difficultyLevel = 'medium';
    }
    
    // 保存变式题
    const insertVariant = db.prepare(`
      INSERT INTO variant_question 
      (original_session_id, user_id, kp_id, original_question, variant_question, variant_type, difficulty_level)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = insertVariant.run(
      originalSessionId,
      userId,
      session.kp_id,
      session.question_content,
      variantQuestion,
      variantType,
      difficultyLevel
    );
    
    res.json({
      success: true,
      message: '变式题生成成功',
      data: {
        variantId: result.lastInsertRowid,
        originalQuestion: session.question_content,
        variantQuestion,
        variantType,
        difficultyLevel,
        abilityZone,
        kpName: session.kp_name
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '生成变式题失败',
      error: error.message
    });
  }
});

// 获取用户的变式题列表
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { kpId, isUsed } = req.query;
    
    let query = `
      SELECT vq.*, kp.kp_name, kp.chapter, s.question_content as original_question_detail
      FROM variant_question vq
      LEFT JOIN knowledge_point kp ON vq.kp_id = kp.kp_id
      LEFT JOIN session s ON vq.original_session_id = s.session_id
      WHERE vq.user_id = ?
    `;
    const params = [userId];
    
    if (kpId) {
      query += ' AND vq.kp_id = ?';
      params.push(kpId);
    }
    
    if (isUsed !== undefined) {
      query += ' AND vq.is_used = ?';
      params.push(isUsed === 'true' ? 1 : 0);
    }
    
    query += ' ORDER BY vq.create_time DESC';
    
    const variants = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: variants
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取变式题列表失败',
      error: error.message
    });
  }
});

// 标记变式题已使用
router.put('/use/:variantId', (req, res) => {
  try {
    const { variantId } = req.params;
    
    const updateVariant = db.prepare(`
      UPDATE variant_question 
      SET is_used = 1
      WHERE vq_id = ?
    `);
    
    const result = updateVariant.run(variantId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '变式题已标记为已使用'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '变式题不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新变式题状态失败',
      error: error.message
    });
  }
});

// 参数变化变式生成函数
function generateParameterVariant(question, abilityZone) {
  let variant = question;
  
  // 简单的参数替换逻辑
  // 实际应用中应该使用更复杂的算法
  if (abilityZone === 'panic') {
    // 降低难度：简化数字
    variant = question.replace(/\d+/g, (match) => {
      const num = parseInt(match);
      return Math.max(1, Math.floor(num / 2)).toString();
    });
  } else if (abilityZone === 'comfort') {
    // 提高难度：增加复杂度
    variant = question + '（请考虑特殊情况）';
  }
  
  return variant;
}

// 条件变化变式生成函数
function generateConditionVariant(question, abilityZone) {
  // 简单的条件变化逻辑
  if (question.includes('已知')) {
    return question.replace('已知', '假设').replace('求证', '探索');
  }
  return question + '（请从不同角度思考）';
}

// 结构变化变式生成函数
function generateStructureVariant(question, abilityZone) {
  // 简单的结构变化逻辑
  if (question.includes('平行')) {
    return question.replace('平行', '垂直').replace('相等', '互补');
  }
  return question + '（请尝试改变图形结构）';
}

module.exports = router;