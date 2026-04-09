const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 兴趣探索模式路由

// 兴趣话题分类
const INTEREST_CATEGORIES = {
  history: {
    name: '历史',
    description: '历史事件、人物、文化',
    keywords: ['历史', '朝代', '皇帝', '战争', '革命', '古代', '现代']
  },
  science: {
    name: '科学',
    description: '物理、化学、生物、天文',
    keywords: ['科学', '物理', '化学', '生物', '天文', '实验', '发现']
  },
  geography: {
    name: '地理',
    description: '自然地理、人文地理',
    keywords: ['地理', '地球', '气候', '地形', '国家', '城市']
  },
  literature: {
    name: '文学',
    description: '小说、诗歌、散文',
    keywords: ['文学', '小说', '诗歌', '散文', '作家', '作品']
  },
  art: {
    name: '艺术',
    description: '音乐、绘画、雕塑',
    keywords: ['艺术', '音乐', '绘画', '雕塑', '画家', '作品']
  },
  sports: {
    name: '体育',
    description: '运动项目、体育明星',
    keywords: ['体育', '足球', '篮球', '奥运', '运动', '比赛']
  },
  technology: {
    name: '科技',
    description: '计算机、互联网、人工智能',
    keywords: ['科技', '计算机', '互联网', 'AI', '机器人', '编程']
  },
  nature: {
    name: '自然',
    description: '动物、植物、环境',
    keywords: ['自然', '动物', '植物', '环境', '生态', '保护']
  }
};

// 识别兴趣话题类型
function identifyInterestCategory(content) {
  const contentLower = content.toLowerCase();
  
  for (const [category, info] of Object.entries(INTEREST_CATEGORIES)) {
    for (const keyword of info.keywords) {
      if (contentLower.includes(keyword)) {
        return {
          category,
          name: info.name,
          description: info.description,
          matchedKeyword: keyword
        };
      }
    }
  }
  
  return {
    category: 'general',
    name: '综合',
    description: '其他兴趣话题',
    matchedKeyword: null
  };
}

// 获取兴趣话题分类列表
router.get('/categories', (req, res) => {
  res.json({
    success: true,
    data: INTEREST_CATEGORIES
  });
});

// 创建兴趣探索会话
router.post('/session', (req, res) => {
  try {
    const { userId, content } = req.body;
    
    if (!userId || !content) {
      return res.status(400).json({
        success: false,
        message: '用户ID和内容不能为空'
      });
    }
    
    // 识别兴趣类型
    const category = identifyInterestCategory(content);
    
    // 创建会话（使用interest作为学科标识）
    const insertSession = db.prepare(`
      INSERT INTO session (user_id, subject, question_content, current_step)
      VALUES (?, ?, ?, ?)
    `);
    
    const result = insertSession.run(
      userId,
      'interest',
      content,
      'interest_exploration'
    );
    
    res.json({
      success: true,
      message: '兴趣探索会话创建成功',
      data: {
        sessionId: result.lastInsertRowid,
        category,
        content
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建兴趣探索会话失败',
      error: error.message
    });
  }
});

// 获取用户的兴趣探索记录
router.get('/history/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { category, limit = 20 } = req.query;
    
    let query = `
      SELECT s.*, ir.ai_response, ir.create_time as interaction_time
      FROM session s
      LEFT JOIN interaction_record ir ON s.session_id = ir.session_id
      WHERE s.user_id = ? AND s.subject = 'interest'
    `;
    const params = [userId];
    
    query += ' ORDER BY s.create_time DESC LIMIT ?';
    params.push(parseInt(limit));
    
    const sessions = db.prepare(query).all(...params);
    
    // 分析兴趣分布
    const categoryStats = {};
    sessions.forEach(s => {
      const cat = identifyInterestCategory(s.question_content);
      categoryStats[cat.category] = (categoryStats[cat.category] || 0) + 1;
    });
    
    res.json({
      success: true,
      data: {
        sessions,
        categoryStats,
        total: sessions.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取兴趣探索历史失败',
      error: error.message
    });
  }
});

// 获取用户的兴趣能力评估
router.get('/ability/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取所有兴趣相关会话
    const sessions = db.prepare(`
      SELECT * FROM session
      WHERE user_id = ? AND subject = 'interest'
      ORDER BY create_time DESC
    `).all(userId);
    
    // 按兴趣类别分组统计
    const categoryStats = {};
    sessions.forEach(s => {
      const cat = identifyInterestCategory(s.question_content);
      if (!categoryStats[cat.category]) {
        categoryStats[cat.category] = {
          name: cat.name,
          count: 0,
          lastExplored: null
        };
      }
      categoryStats[cat.category].count++;
      if (!categoryStats[cat.category].lastExplored || s.create_time > categoryStats[cat.category].lastExplored) {
        categoryStats[cat.category].lastExplored = s.create_time;
      }
    });
    
    // 计算最近发展区建议
    const zpdSuggestions = [];
    Object.entries(categoryStats).forEach(([category, stats]) => {
      if (stats.count < 3) {
        zpdSuggestions.push({
          category,
          name: stats.name,
          suggestion: '可以多探索这个领域，建立基础知识',
          level: 'beginner'
        });
      } else if (stats.count < 10) {
        zpdSuggestions.push({
          category,
          name: stats.name,
          suggestion: '已经有一定基础，可以深入学习特定方向',
          level: 'intermediate'
        });
      } else {
        zpdSuggestions.push({
          category,
          name: stats.name,
          suggestion: '在这个领域有丰富探索经验，可以尝试专业方向',
          level: 'advanced'
        });
      }
    });
    
    res.json({
      success: true,
      data: {
        categoryStats,
        zpdSuggestions,
        totalSessions: sessions.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取兴趣能力评估失败',
      error: error.message
    });
  }
});

// 获取兴趣探索推荐
router.get('/recommendations/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取用户的历史兴趣
    const sessions = db.prepare(`
      SELECT question_content FROM session
      WHERE user_id = ? AND subject = 'interest'
      ORDER BY create_time DESC
      LIMIT 10
    `).all(userId);
    
    // 分析用户兴趣偏好
    const exploredCategories = new Set();
    sessions.forEach(s => {
      const cat = identifyInterestCategory(s.question_content);
      exploredCategories.add(cat.category);
    });
    
    // 推荐未探索的领域
    const recommendations = [];
    Object.entries(INTEREST_CATEGORIES).forEach(([category, info]) => {
      if (!exploredCategories.has(category)) {
        recommendations.push({
          category,
          name: info.name,
          description: info.description,
          reason: '您还没有探索过这个领域，可以尝试一下'
        });
      }
    });
    
    res.json({
      success: true,
      data: {
        recommendations: recommendations.slice(0, 5),
        exploredCategories: Array.from(exploredCategories)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取兴趣探索推荐失败',
      error: error.message
    });
  }
});

module.exports = router;