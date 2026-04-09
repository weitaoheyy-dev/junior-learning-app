const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 道德与法治学科路由

// 获取道法知识点列表
router.get('/knowledge-points', (req, res) => {
  try {
    const { chapter, grade } = req.query;
    
    let query = `
      SELECT * FROM knowledge_point 
      WHERE subject = 'politics'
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
      message: '获取道法知识点失败',
      error: error.message
    });
  }
});

// 获取道法章节列表
router.get('/chapters', (req, res) => {
  try {
    const chapters = db.prepare(`
      SELECT DISTINCT chapter, grade
      FROM knowledge_point
      WHERE subject = 'politics'
      ORDER BY grade, chapter
    `).all();
    
    res.json({
      success: true,
      data: chapters
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取道法章节失败',
      error: error.message
    });
  }
});

// 获取用户的道法能力评估
router.get('/ability/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const assessments = db.prepare(`
      SELECT aa.*, kp.kp_name, kp.chapter, kp.grade
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND kp.subject = 'politics'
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
      message: '获取道法能力评估失败',
      error: error.message
    });
  }
});

// 获取道法错题分析
router.get('/errors/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const errors = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.chapter
      FROM wrong_question wq
      JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? AND kp.subject = 'politics'
      ORDER BY wq.create_time DESC
    `).all(userId);
    
    // 按章节分类统计
    const errorStats = {};
    errors.forEach(e => {
      const chapter = e.chapter || '其他';
      errorStats[chapter] = (errorStats[chapter] || 0) + 1;
    });
    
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
      message: '获取道法错题分析失败',
      error: error.message
    });
  }
});

module.exports = router;