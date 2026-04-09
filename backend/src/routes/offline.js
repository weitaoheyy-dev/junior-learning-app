const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 离线缓存功能路由

// 获取用户的离线缓存数据
router.get('/cache/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { lastSync } = req.query; // 上次同步时间
    
    let syncFilter = '';
    const params = [userId];
    
    if (lastSync) {
      syncFilter = "AND update_time > ?";
      params.push(lastSync);
    }
    
    // 获取用户信息
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 获取最近的会话
    const recentSessions = db.prepare(`
      SELECT * FROM session 
      WHERE user_id = ? ${syncFilter}
      ORDER BY update_time DESC
      LIMIT 50
    `).all(...params);
    
    // 获取最近的交互记录
    const recentInteractions = db.prepare(`
      SELECT ir.*, kp.kp_name, kp.subject
      FROM interaction_record ir
      LEFT JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.user_id = ? ${syncFilter}
      ORDER BY ir.create_time DESC
      LIMIT 100
    `).all(...params);
    
    // 获取错题本
    const wrongQuestions = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.subject, kp.chapter
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? ${syncFilter}
      ORDER BY wq.next_review_date ASC
    `).all(...params);
    
    // 获取能力评估
    const abilityAssessments = db.prepare(`
      SELECT aa.*, kp.kp_name, kp.subject, kp.chapter
      FROM ability_assessment aa
      LEFT JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? ${syncFilter}
    `).all(...params);
    
    // 获取学习计划
    const studyPlans = db.prepare(`
      SELECT * FROM study_plan
      WHERE user_id = ? AND status = 'active'
      ORDER BY create_time DESC
    `).all(userId);
    
    // 获取知识点列表（全量）
    const knowledgePoints = db.prepare(`
      SELECT * FROM knowledge_point
      ORDER BY subject, chapter, kp_id
    `).all();
    
    // 获取几何模型（全量）
    const geometryModels = db.prepare(`
      SELECT * FROM geometry_model
      ORDER BY model_id
    `).all();
    
    const cacheData = {
      user,
      recentSessions,
      recentInteractions,
      wrongQuestions,
      abilityAssessments,
      studyPlans,
      knowledgePoints,
      geometryModels,
      syncTime: new Date().toISOString(),
      cacheVersion: '1.0'
    };
    
    res.json({
      success: true,
      data: cacheData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取离线缓存数据失败',
      error: error.message
    });
  }
});

// 获取今日复习内容（离线可用）
router.get('/review/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const today = new Date().toISOString().split('T')[0];
    
    // 获取今日需要复习的错题
    const todayReview = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.subject, kp.chapter
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? 
        AND wq.next_review_date <= ? 
        AND wq.mastery_level != 'mastered'
      ORDER BY wq.next_review_date ASC, wq.review_count ASC
    `).all(userId, today);
    
    res.json({
      success: true,
      data: {
        date: today,
        reviewItems: todayReview,
        count: todayReview.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取今日复习内容失败',
      error: error.message
    });
  }
});

// 获取错题本（离线可用）
router.get('/wrong-questions/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { subject } = req.query;
    
    let query = `
      SELECT wq.*, kp.kp_name, kp.subject, kp.chapter
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ?
    `;
    const params = [userId];
    
    if (subject) {
      query += ' AND kp.subject = ?';
      params.push(subject);
    }
    
    query += ' ORDER BY wq.create_time DESC';
    
    const wrongQuestions = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: wrongQuestions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取错题本失败',
      error: error.message
    });
  }
});

// 获取学习记录（离线可用）
router.get('/history/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { days = 7 } = req.query;
    
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    
    // 获取每日学习统计
    const dailyStats = db.prepare(`
      SELECT 
        DATE(ir.create_time) as date,
        COUNT(DISTINCT ir.session_id) as session_count,
        COUNT(ir.record_id) as interaction_count,
        SUM(ir.is_correct) as correct_count
      FROM interaction_record ir
      WHERE ir.user_id = ? AND ir.create_time >= ?
      GROUP BY DATE(ir.create_time)
      ORDER BY date DESC
    `).all(userId, startDate.toISOString());
    
    res.json({
      success: true,
      data: {
        dailyStats,
        period: {
          start: startDate.toISOString().split('T')[0],
          end: new Date().toISOString().split('T')[0],
          days: parseInt(days)
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习记录失败',
      error: error.message
    });
  }
});

// 获取知识点列表（离线可用）
router.get('/knowledge-points', (req, res) => {
  try {
    const { subject } = req.query;
    
    let query = 'SELECT * FROM knowledge_point';
    const params = [];
    
    if (subject) {
      query += ' WHERE subject = ?';
      params.push(subject);
    }
    
    query += ' ORDER BY subject, chapter, kp_id';
    
    const kps = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: kps
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取知识点列表失败',
      error: error.message
    });
  }
});

// 获取阅读理解公式（离线可用）
router.get('/reading-formulas', (req, res) => {
  const formulas = [
    {
      id: 1,
      type: '概括主旨',
      formula: '本文通过...（事件/描写），表达了...（情感/观点），揭示了...（道理/主题）'
    },
    {
      id: 2,
      type: '分析人物形象',
      formula: '从...（原文依据）可以看出，XX是一个...（性格特点）的人'
    },
    {
      id: 3,
      type: '理解句子含义',
      formula: '这句话表面意思是...，深层含义是...，表达了作者...的情感'
    },
    {
      id: 4,
      type: '分析修辞手法',
      formula: '这里运用了...（修辞手法），把...比作/拟人化为...，生动形象地写出了...的特点'
    },
    {
      id: 5,
      type: '分析写作手法',
      formula: '作者采用了...（手法），通过...（具体内容），起到了...的作用'
    },
    {
      id: 6,
      type: '分析段落作用',
      formula: '这段在内容上...，在结构上...（开头/中间/结尾的作用）'
    }
  ];
  
  res.json({
    success: true,
    data: formulas
  });
});

// 获取作文技巧（离线可用）
router.get('/writing-tips', (req, res) => {
  const tips = [
    { id: 1, category: '开头技巧', title: '开门见山式', description: '直接点明主题，简洁有力' },
    { id: 2, category: '开头技巧', title: '环境渲染式', description: '通过描写环境烘托气氛' },
    { id: 3, category: '中间技巧', title: '详略得当', description: '重点部分详细写，次要部分简略写' },
    { id: 4, category: '中间技巧', title: '以小见大', description: '通过小事反映大主题' },
    { id: 5, category: '结尾技巧', title: '首尾呼应式', description: '结尾与开头照应，结构完整' },
    { id: 6, category: '结尾技巧', title: '升华主题式', description: '在结尾点明深层含义' }
  ];
  
  res.json({
    success: true,
    data: tips
  });
});

module.exports = router;