const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 专项训练路由

// 创建专项训练记录
router.post('/', (req, res) => {
  try {
    const { userId, trainingType, kpId, sessionId, score, durationSeconds } = req.body;
    
    if (!userId || !trainingType) {
      return res.status(400).json({
        success: false,
        message: '用户ID和训练类型不能为空'
      });
    }
    
    // 验证训练类型是否有效
    const validTypes = ['review', 'reverse_deduction', 'logic_node', 'equivalent_substitution', 'standard'];
    if (!validTypes.includes(trainingType)) {
      return res.status(400).json({
        success: false,
        message: `无效的训练类型: ${trainingType}。有效类型: ${validTypes.join(', ')}`
      });
    }
    
    const insertTraining = db.prepare(`
      INSERT INTO training_record 
      (user_id, training_type, kp_id, session_id, score, duration_seconds)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    const result = insertTraining.run(userId, trainingType, kpId, sessionId, score, durationSeconds);
    
    res.json({
      success: true,
      message: '专项训练记录创建成功',
      data: {
        trId: result.lastInsertRowid,
        trainingType,
        score,
        durationSeconds
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建专项训练记录失败',
      error: error.message
    });
  }
});

// 获取用户的专项训练记录
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { trainingType, kpId } = req.query;
    
    let query = `
      SELECT tr.*, kp.kp_name, kp.chapter
      FROM training_record tr
      LEFT JOIN knowledge_point kp ON tr.kp_id = kp.kp_id
      WHERE tr.user_id = ?
    `;
    const params = [userId];
    
    if (trainingType) {
      query += ' AND tr.training_type = ?';
      params.push(trainingType);
    }
    
    if (kpId) {
      query += ' AND tr.kp_id = ?';
      params.push(kpId);
    }
    
    query += ' ORDER BY tr.create_time DESC';
    
    const records = db.prepare(query).all(...params);
    
    // 统计信息
    const stats = {
      total: records.length,
      completed: records.filter(r => r.completion_status === 'completed').length,
      inProgress: records.filter(r => r.completion_status === 'in_progress').length,
      avgScore: records.length > 0 
        ? records.reduce((sum, r) => sum + (r.score || 0), 0) / records.length 
        : 0,
      byType: {}
    };
    
    records.forEach(r => {
      if (!stats.byType[r.training_type]) {
        stats.byType[r.training_type] = { count: 0, avgScore: 0 };
      }
      stats.byType[r.training_type].count++;
      stats.byType[r.training_type].avgScore += r.score || 0;
    });
    
    Object.keys(stats.byType).forEach(type => {
      if (stats.byType[type].count > 0) {
        stats.byType[type].avgScore /= stats.byType[type].count;
      }
    });
    
    res.json({
      success: true,
      data: {
        records,
        stats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取专项训练记录失败',
      error: error.message
    });
  }
});

// 更新专项训练记录
router.put('/:trId', (req, res) => {
  try {
    const { trId } = req.params;
    const { score, durationSeconds, completionStatus } = req.body;
    
    const updateTraining = db.prepare(`
      UPDATE training_record 
      SET score = COALESCE(?, score),
          duration_seconds = COALESCE(?, duration_seconds),
          completion_status = COALESCE(?, completion_status)
      WHERE tr_id = ?
    `);
    
    const result = updateTraining.run(score, durationSeconds, completionStatus, trId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '专项训练记录更新成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '专项训练记录不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新专项训练记录失败',
      error: error.message
    });
  }
});

// 获取专项训练类型
router.get('/types', (req, res) => {
  res.json({
    success: true,
    data: {
      review: '审题专项训练',
      reverse_deduction: '逆向倒推专项训练',
      logic_node: '逻辑节点拆解训练',
      equivalent_substitution: '等量代换专项训练',
      standard: '答题规范专项训练'
    }
  });
});

// 获取用户的专项训练统计
router.get('/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const records = db.prepare(`
      SELECT training_type, COUNT(*) as count, AVG(score) as avgScore
      FROM training_record
      WHERE user_id = ?
      GROUP BY training_type
    `).all(userId);
    
    const totalStats = db.prepare(`
      SELECT 
        COUNT(*) as totalTrainings,
        AVG(score) as overallAvgScore,
        SUM(duration_seconds) as totalDuration
      FROM training_record
      WHERE user_id = ?
    `).get(userId);
    
    res.json({
      success: true,
      data: {
        byType: records,
        overall: totalStats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取专项训练统计失败',
      error: error.message
    });
  }
});

module.exports = router;