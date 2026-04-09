const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 艾宾浩斯遗忘曲线复习间隔（天数）
const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60];

// 添加错题到错题本
router.post('/', (req, res) => {
  try {
    const { sessionId, userId, errorType, errorAnalysis } = req.body;
    
    if (!sessionId || !userId) {
      return res.status(400).json({
        success: false,
        message: '会话ID和用户ID不能为空'
      });
    }
    
    // 获取会话信息
    const session = db.prepare(`
      SELECT s.*, kp.kp_id, kp.kp_name
      FROM session s
      LEFT JOIN knowledge_point kp ON s.kp_id = kp.kp_id
      WHERE s.session_id = ?
    `).get(sessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    // 获取最后一次交互记录
    const lastInteraction = db.prepare(`
      SELECT * FROM interaction_record
      WHERE session_id = ?
      ORDER BY create_time DESC
      LIMIT 1
    `).get(sessionId);
    
    // 计算下次复习日期（基于艾宾浩斯曲线）
    const today = new Date();
    const nextReviewDate = new Date(today);
    nextReviewDate.setDate(today.getDate() + REVIEW_INTERVALS[0]);
    
    // 检查是否已经添加过
    const existing = db.prepare(`
      SELECT * FROM wrong_question
      WHERE session_id = ? AND user_id = ?
    `).get(sessionId, userId);
    
    if (existing) {
      return res.json({
        success: false,
        message: '该题目已在错题本中'
      });
    }
    
    // 添加错题记录
    const insertWrong = db.prepare(`
      INSERT INTO wrong_question 
      (user_id, session_id, kp_id, question_content, student_answer, error_type, error_analysis, next_review_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = insertWrong.run(
      userId,
      sessionId,
      session.kp_id,
      session.question_content,
      lastInteraction ? lastInteraction.student_input : '',
      errorType || '未分类',
      errorAnalysis || '',
      nextReviewDate.toISOString().split('T')[0]
    );
    
    res.json({
      success: true,
      message: '已添加到错题本',
      data: {
        wqId: result.lastInsertRowid,
        questionContent: session.question_content,
        kpName: session.kp_name,
        nextReviewDate: nextReviewDate.toISOString().split('T')[0]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '添加错题失败',
      error: error.message
    });
  }
});

// 获取用户的错题列表
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { kpId, masteryLevel } = req.query;
    
    let query = `
      SELECT wq.*, kp.kp_name, kp.chapter
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ?
    `;
    const params = [userId];
    
    if (kpId) {
      query += ' AND wq.kp_id = ?';
      params.push(kpId);
    }
    
    if (masteryLevel) {
      query += ' AND wq.mastery_level = ?';
      params.push(masteryLevel);
    }
    
    query += ' ORDER BY wq.next_review_date ASC';
    
    const wrongQuestions = db.prepare(query).all(...params);
    
    // 统计信息
    const stats = {
      total: wrongQuestions.length,
      unmastered: wrongQuestions.filter(wq => wq.mastery_level === 'unmastered').length,
      mastering: wrongQuestions.filter(wq => wq.mastery_level === 'mastering').length,
      mastered: wrongQuestions.filter(wq => wq.mastery_level === 'mastered').length
    };
    
    res.json({
      success: true,
      data: {
        wrongQuestions,
        stats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取错题列表失败',
      error: error.message
    });
  }
});

// 获取今日需要复习的错题
router.get('/review/today/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const today = new Date().toISOString().split('T')[0];
    
    const todayReview = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.chapter
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? AND wq.next_review_date <= ? AND wq.mastery_level != 'mastered'
      ORDER BY wq.next_review_date ASC
    `).all(userId, today);
    
    res.json({
      success: true,
      data: todayReview
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取今日复习错题失败',
      error: error.message
    });
  }
});

// 更新错题复习状态
router.put('/review/:wqId', (req, res) => {
  try {
    const { wqId } = req.params;
    const { isCorrect, masteryLevel } = req.body;
    
    // 获取错题信息
    const wrongQuestion = db.prepare(`
      SELECT * FROM wrong_question WHERE wq_id = ?
    `).get(wqId);
    
    if (!wrongQuestion) {
      return res.status(404).json({
        success: false,
        message: '错题不存在'
      });
    }
    
    // 更新复习次数和下次复习日期
    const newReviewCount = wrongQuestion.review_count + 1;
    const intervalIndex = Math.min(newReviewCount - 1, REVIEW_INTERVALS.length - 1);
    const nextReviewDate = new Date();
    nextReviewDate.setDate(nextReviewDate.getDate() + REVIEW_INTERVALS[intervalIndex]);
    
    // 确定掌握状态
    let newMasteryLevel = masteryLevel;
    if (!newMasteryLevel) {
      if (isCorrect && newReviewCount >= 3) {
        newMasteryLevel = 'mastered';
      } else if (isCorrect) {
        newMasteryLevel = 'mastering';
      } else {
        newMasteryLevel = 'unmastered';
      }
    }
    
    // 更新记录
    const updateWrong = db.prepare(`
      UPDATE wrong_question 
      SET review_count = ?, mastery_level = ?, next_review_date = ?, update_time = CURRENT_TIMESTAMP
      WHERE wq_id = ?
    `);
    
    updateWrong.run(newReviewCount, newMasteryLevel, nextReviewDate.toISOString().split('T')[0], wqId);
    
    res.json({
      success: true,
      message: '复习状态已更新',
      data: {
        wqId,
        reviewCount: newReviewCount,
        masteryLevel: newMasteryLevel,
        nextReviewDate: nextReviewDate.toISOString().split('T')[0]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新复习状态失败',
      error: error.message
    });
  }
});

// 删除错题
router.delete('/:wqId', (req, res) => {
  try {
    const { wqId } = req.params;
    
    const result = db.prepare('DELETE FROM wrong_question WHERE wq_id = ?').run(wqId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '错题已删除'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '错题不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除错题失败',
      error: error.message
    });
  }
});

module.exports = router;