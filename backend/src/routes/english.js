const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 英语学科路由

// 获取英语知识点列表
router.get('/knowledge-points', (req, res) => {
  try {
    const { chapter, grade } = req.query;
    
    let query = `
      SELECT * FROM knowledge_point 
      WHERE subject = 'english'
    `;
    const params = [];
    
    if (grade) {
      query += ' AND grade = ?';
      params.push(grade);
    }
    
    if (chapter) {
      query += ' AND chapter = ?';
      params.push(chapter);
    }
    
    query += ' ORDER BY kp_id ASC';
    
    const kps = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: kps
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取英语知识点失败',
      error: error.message
    });
  }
});

// 获取英语章节列表
router.get('/chapters', (req, res) => {
  try {
    const chapters = db.prepare(`
      SELECT DISTINCT chapter, grade
      FROM knowledge_point
      WHERE subject = 'english'
      ORDER BY grade, chapter
    `).all();
    
    res.json({
      success: true,
      data: chapters
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取英语章节失败',
      error: error.message
    });
  }
});

// 获取用户的英语能力评估
router.get('/ability/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const assessments = db.prepare(`
      SELECT aa.*, kp.kp_name, kp.chapter, kp.grade
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND kp.subject = 'english'
      ORDER BY kp.chapter, kp.kp_name
    `).all(userId);
    
    // 统计各能力区间数量
    const zoneStats = {
      comfort: assessments.filter(a => a.ability_zone === 'comfort').length,
      zpd: assessments.filter(a => a.ability_zone === 'zpd').length,
      panic: assessments.filter(a => a.ability_zone === 'panic').length
    };
    
    res.json({
      success: true,
      data: {
        assessments,
        zoneStats,
        total: assessments.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取英语能力评估失败',
      error: error.message
    });
  }
});

// 获取英语错题分析
router.get('/errors/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取英语相关的错题
    const errors = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.chapter
      FROM wrong_question wq
      JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? AND kp.subject = 'english'
      ORDER BY wq.create_time DESC
    `).all(userId);
    
    // 分类统计错误类型
    const errorStats = {
      vocabulary: errors.filter(e => e.error_type === '词汇错误').length,
      grammar: errors.filter(e => e.error_type === '语法错误').length,
      review: errors.filter(e => e.error_type === '审题错误').length,
      other: errors.filter(e => !['词汇错误', '语法错误', '审题错误'].includes(e.error_type)).length
    };
    
    res.json({
      success: true,
      data: {
        errors,
        errorStats,
        total: errors.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取英语错题分析失败',
      error: error.message
    });
  }
});

// 获取语法专项训练题目
router.get('/grammar/:tense', (req, res) => {
  try {
    const { tense } = req.params;
    
    // 四种时态：一般现在时、一般过去时、现在进行时、过去进行时
    const validTenses = ['present_simple', 'past_simple', 'present_continuous', 'past_continuous'];
    
    if (!validTenses.includes(tense)) {
      return res.status(400).json({
        success: false,
        message: `无效的时态类型。有效类型: ${validTenses.join(', ')}`
      });
    }
    
    // 获取对应时态的知识点
    const kps = db.prepare(`
      SELECT * FROM knowledge_point
      WHERE subject = 'english' AND chapter LIKE ?
      ORDER BY kp_id
    `).all(`%${tense}%`);
    
    res.json({
      success: true,
      data: {
        tense,
        knowledgePoints: kps
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取语法专项训练失败',
      error: error.message
    });
  }
});

// 获取背单词模块数据
router.get('/vocabulary/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 10 } = req.query;
    
    // 获取需要复习的单词（基于间隔重复）
    const today = new Date().toISOString().split('T')[0];
    
    const words = db.prepare(`
      SELECT wq.*, kp.kp_name
      FROM wrong_question wq
      JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? 
        AND kp.subject = 'english'
        AND kp.chapter = 'vocabulary'
        AND (wq.next_review_date <= ? OR wq.next_review_date IS NULL)
        AND wq.mastery_level != 'mastered'
      ORDER BY wq.next_review_date ASC
      LIMIT ?
    `).all(userId, today, parseInt(limit));
    
    res.json({
      success: true,
      data: {
        words,
        count: words.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取背单词数据失败',
      error: error.message
    });
  }
});

// 更新单词掌握状态
router.put('/vocabulary/:wqId', (req, res) => {
  try {
    const { wqId } = req.params;
    const { isCorrect, masteryLevel } = req.body;
    
    // 艾宾浩斯复习间隔
    const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60];
    
    // 获取当前记录
    const word = db.prepare('SELECT * FROM wrong_question WHERE wq_id = ?').get(wqId);
    
    if (!word) {
      return res.status(404).json({
        success: false,
        message: '单词记录不存在'
      });
    }
    
    // 更新复习次数和下次复习日期
    const newReviewCount = word.review_count + 1;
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
    const updateWord = db.prepare(`
      UPDATE wrong_question 
      SET review_count = ?, mastery_level = ?, next_review_date = ?, update_time = CURRENT_TIMESTAMP
      WHERE wq_id = ?
    `);
    
    updateWord.run(newReviewCount, newMasteryLevel, nextReviewDate.toISOString().split('T')[0], wqId);
    
    res.json({
      success: true,
      message: '单词状态已更新',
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
      message: '更新单词状态失败',
      error: error.message
    });
  }
});

module.exports = router;