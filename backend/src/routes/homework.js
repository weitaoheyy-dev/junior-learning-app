const express = require('express');
const router = express.Router();
const { db } = require('../db/init');
const { generateAiResponse } = require('../services/volcanoService');

// 作业拍照批改路由

// 创建作业批改任务
router.post('/', async (req, res) => {
  try {
    const { userId, subject, images, description } = req.body;
    
    if (!userId || !subject) {
      return res.status(400).json({
        success: false,
        message: '用户ID和学科不能为空'
      });
    }
    
    // 创建作业批改记录
    const insertHomework = db.prepare(`
      INSERT INTO homework_correction (user_id, subject, description, images, status)
      VALUES (?, ?, ?, ?, 'pending')
    `);
    
    const imagesJson = images ? JSON.stringify(images) : '[]';
    const result = insertHomework.run(userId, subject, description || '', imagesJson);
    
    res.json({
      success: true,
      message: '作业批改任务创建成功',
      data: {
        homeworkId: result.lastInsertRowid,
        subject,
        status: 'pending'
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建作业批改任务失败',
      error: error.message
    });
  }
});

// 提交作业答案进行批改
router.post('/submit/:homeworkId', async (req, res) => {
  try {
    const { homeworkId } = req.params;
    const { answers } = req.body;
    
    if (!answers || !Array.isArray(answers)) {
      return res.status(400).json({
        success: false,
        message: '请提供答案数组'
      });
    }
    
    // 获取作业信息
    const homework = db.prepare('SELECT * FROM homework_correction WHERE hw_id = ?').get(homeworkId);
    
    if (!homework) {
      return res.status(404).json({
        success: false,
        message: '作业不存在'
      });
    }
    
    // 批改答案
    const correctionResults = [];
    let totalScore = 0;
    let correctCount = 0;
    
    for (let i = 0; i < answers.length; i++) {
      const answer = answers[i];
      
      // 简单的批改逻辑（实际应该调用豆包多模态API）
      const isCorrect = answer.userAnswer && answer.userAnswer.length > 0;
      const score = isCorrect ? 10 : 0;
      
      correctionResults.push({
        questionIndex: i + 1,
        userAnswer: answer.userAnswer,
        isCorrect,
        score,
        feedback: isCorrect ? '回答正确' : '回答不完整或错误'
      });
      
      totalScore += score;
      if (isCorrect) correctCount++;
    }
    
    // 更新作业状态
    const updateHomework = db.prepare(`
      UPDATE homework_correction 
      SET status = 'completed', 
          results = ?,
          total_score = ?,
          correct_count = ?,
          update_time = CURRENT_TIMESTAMP
      WHERE hw_id = ?
    `);
    
    updateHomework.run(
      JSON.stringify(correctionResults),
      totalScore,
      correctCount,
      homeworkId
    );
    
    // 如果有错误，添加到错题本
    for (const result of correctionResults) {
      if (!result.isCorrect && answer.questionContent) {
        const insertWrong = db.prepare(`
          INSERT INTO wrong_question 
          (user_id, session_id, kp_id, question_content, student_answer, error_type, next_review_date)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        
        const nextReviewDate = new Date();
        nextReviewDate.setDate(nextReviewDate.getDate() + 1);
        
        insertWrong.run(
          homework.user_id,
          null,
          null,
          answer.questionContent,
          result.userAnswer,
          '审题错误',
          nextReviewDate.toISOString().split('T')[0]
        );
      }
    }
    
    res.json({
      success: true,
      message: '作业批改完成',
      data: {
        homeworkId,
        totalScore,
        correctCount,
        totalCount: answers.length,
        accuracy: ((correctCount / answers.length) * 100).toFixed(2),
        results: correctionResults
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '作业批改失败',
      error: error.message
    });
  }
});

// 获取用户的作业批改历史
router.get('/history/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { subject, status } = req.query;
    
    let query = 'SELECT * FROM homework_correction WHERE user_id = ?';
    const params = [userId];
    
    if (subject) {
      query += ' AND subject = ?';
      params.push(subject);
    }
    
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    
    query += ' ORDER BY create_time DESC';
    
    const homeworks = db.prepare(query).all(...params);
    
    // 解析JSON字段
    homeworks.forEach(hw => {
      hw.images = hw.images ? JSON.parse(hw.images) : [];
      hw.results = hw.results ? JSON.parse(hw.results) : [];
    });
    
    res.json({
      success: true,
      data: homeworks
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取作业批改历史失败',
      error: error.message
    });
  }
});

// 获取单个作业详情
router.get('/:homeworkId', (req, res) => {
  try {
    const { homeworkId } = req.params;
    
    const homework = db.prepare('SELECT * FROM homework_correction WHERE hw_id = ?').get(homeworkId);
    
    if (!homework) {
      return res.status(404).json({
        success: false,
        message: '作业不存在'
      });
    }
    
    // 解析JSON字段
    homework.images = homework.images ? JSON.parse(homework.images) : [];
    homework.results = homework.results ? JSON.parse(homework.results) : [];
    
    res.json({
      success: true,
      data: homework
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取作业详情失败',
      error: error.message
    });
  }
});

// 删除作业记录
router.delete('/:homeworkId', (req, res) => {
  try {
    const { homeworkId } = req.params;
    
    const result = db.prepare('DELETE FROM homework_correction WHERE hw_id = ?').run(homeworkId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '作业记录删除成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '作业不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除作业记录失败',
      error: error.message
    });
  }
});

// 获取作业批改统计
router.get('/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const stats = db.prepare(`
      SELECT 
        subject,
        COUNT(*) as total_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
        AVG(total_score) as avg_score,
        AVG(correct_count * 100.0 / NULLIF(JSON_ARRAY_LENGTH(results), 0)) as avg_accuracy
      FROM homework_correction
      WHERE user_id = ?
      GROUP BY subject
    `).all(userId);
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取作业统计失败',
      error: error.message
    });
  }
});

module.exports = router;