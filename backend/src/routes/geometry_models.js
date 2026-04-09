const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 几何模型路由

// 获取所有几何模型
router.get('/', (req, res) => {
  try {
    const models = db.prepare(`
      SELECT * FROM geometry_model
      ORDER BY model_id ASC
    `).all();
    
    res.json({
      success: true,
      data: models
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取几何模型列表失败',
      error: error.message
    });
  }
});

// 获取单个几何模型
router.get('/:modelId', (req, res) => {
  try {
    const { modelId } = req.params;
    
    const model = db.prepare(`
      SELECT * FROM geometry_model WHERE model_id = ?
    `).get(modelId);
    
    if (!model) {
      return res.status(404).json({
        success: false,
        message: '几何模型不存在'
      });
    }
    
    res.json({
      success: true,
      data: model
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取几何模型失败',
      error: error.message
    });
  }
});

// 自动识别题目所属几何模型（基于关键词匹配）
router.post('/identify', (req, res) => {
  try {
    const { questionContent } = req.body;
    
    if (!questionContent) {
      return res.status(400).json({
        success: false,
        message: '题目内容不能为空'
      });
    }
    
    // 获取所有模型
    const models = db.prepare('SELECT * FROM geometry_model').all();
    
    // 简单的关键词匹配算法
    const matchedModels = [];
    models.forEach(model => {
      const keywords = [
        ...model.model_characteristics.split('、'),
        ...model.typical_features.split('、')
      ];
      
      let matchScore = 0;
      keywords.forEach(keyword => {
        if (questionContent.includes(keyword)) {
          matchScore++;
        }
      });
      
      if (matchScore > 0) {
        matchedModels.push({
          ...model,
          matchScore
        });
      }
    });
    
    // 按匹配分数排序
    matchedModels.sort((a, b) => b.matchScore - a.matchScore);
    
    res.json({
      success: true,
      data: {
        questionContent,
        matchedModels: matchedModels.slice(0, 3), // 返回前3个最匹配的模型
        topMatch: matchedModels.length > 0 ? matchedModels[0] : null
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '识别几何模型失败',
      error: error.message
    });
  }
});

// 为会话题目指定几何模型
router.post('/assign/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const { modelId } = req.body;
    
    if (!modelId) {
      return res.status(400).json({
        success: false,
        message: '请指定几何模型ID'
      });
    }
    
    // 验证模型是否存在
    const model = db.prepare('SELECT * FROM geometry_model WHERE model_id = ?').get(modelId);
    if (!model) {
      return res.status(404).json({
        success: false,
        message: '几何模型不存在'
      });
    }
    
    // 获取会话信息
    const session = db.prepare('SELECT * FROM session WHERE session_id = ?').get(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    // 更新会话的知识点（使用geometry_model作为知识点）
    // 这里假设geometry_model和knowledge_point有关联关系
    // 如果需要更复杂的关系，可以创建额外的关联表
    
    // 自动识别并返回结果
    const questionContent = session.question_content;
    const matchedModels = [];
    const keywords = [
      ...model.model_characteristics.split('、'),
      ...model.typical_features.split('、')
    ];
    
    let matchScore = 0;
    keywords.forEach(keyword => {
      if (questionContent.includes(keyword)) {
        matchScore++;
      }
    });
    
    matchedModels.push({
      ...model,
      matchScore
    });
    
    res.json({
      success: true,
      message: '几何模型已关联',
      data: {
        sessionId,
        questionContent,
        assignedModel: model,
        matchScore
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '关联几何模型失败',
      error: error.message
    });
  }
});

// 获取用户的几何模型使用统计
router.get('/stats/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取用户的所有会话
    const sessions = db.prepare(`
      SELECT * FROM session WHERE user_id = ?
    `).all(userId);
    
    // 统计每个模型的使用次数
    const modelStats = {};
    sessions.forEach(session => {
      // 这里需要根据实际的模型关联方式来统计
      // 目前使用简单的关键词匹配来估算
      if (session.question_content) {
        const questionContent = session.question_content;
        
        // 简单统计关键词出现次数
        if (questionContent.includes('平行')) {
          modelStats['平行线模型'] = (modelStats['平行线模型'] || 0) + 1;
        }
        if (questionContent.includes('三角形')) {
          modelStats['三角形模型'] = (modelStats['三角形模型'] || 0) + 1;
        }
        if (questionContent.includes('垂直')) {
          modelStats['垂直与平行线'] = (modelStats['垂直与平行线'] || 0) + 1;
        }
      }
    });
    
    res.json({
      success: true,
      data: {
        totalSessions: sessions.length,
        modelStats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取几何模型统计失败',
      error: error.message
    });
  }
});

module.exports = router;