const express = require('express');
const router = express.Router();
const { db } = require('../db/init');
const { getAvailableModels, switchModel, loadVolcConfig, saveVolcConfig } = require('../services/volcanoService');

// 获取所有可用模型
router.get('/', (req, res) => {
  try {
    const result = getAvailableModels();
    res.json(result);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取模型列表失败',
      error: error.message
    });
  }
});

// 切换模型
router.post('/switch', (req, res) => {
  try {
    const { modelType } = req.body;
    
    if (!modelType) {
      return res.status(400).json({
        success: false,
        message: '请指定模型类型'
      });
    }
    
    const result = switchModel(modelType);
    
    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '切换模型失败',
      error: error.message
    });
  }
});

// 获取当前配置
router.get('/config', (req, res) => {
  try {
    const config = loadVolcConfig();
    const result = getAvailableModels();
    
    res.json({
      success: true,
      data: {
        apiUrl: config.apiUrl,
        models: result.data,
        activeModel: result.activeModel
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取配置失败',
      error: error.message
    });
  }
});

// 获取知识点列表
router.get('/knowledge-points', (req, res) => {
  try {
    const { subject, grade, chapter } = req.query;
    
    let query = 'SELECT * FROM knowledge_point WHERE 1=1';
    const params = [];
    
    if (subject) {
      query += ' AND subject = ?';
      params.push(subject);
    }
    if (grade) {
      query += ' AND grade = ?';
      params.push(grade);
    }
    if (chapter) {
      query += ' AND chapter = ?';
      params.push(chapter);
    }
    
    query += ' ORDER BY create_time DESC';
    
    const knowledgePoints = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: knowledgePoints
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取知识点失败',
      error: error.message
    });
  }
});

// 更新配置
router.put('/config', (req, res) => {
  try {
    const { apiKey, apiUrl, models } = req.body;
    const config = loadVolcConfig();
    
    if (apiKey) config.apiKey = apiKey;
    if (apiUrl) config.apiUrl = apiUrl;
    if (models) {
      // 更新模型配置
      for (const [key, value] of Object.entries(models)) {
        if (config.models[key]) {
          if (value.modelId) config.models[key].modelId = value.modelId;
          if (value.name) config.models[key].name = value.name;
          if (value.description) config.models[key].description = value.description;
        }
      }
    }
    
    if (saveVolcConfig(config)) {
      res.json({
        success: true,
        message: '配置更新成功',
        data: config
      });
    } else {
      res.status(500).json({
        success: false,
        message: '保存配置失败'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新配置失败',
      error: error.message
    });
  }
});

module.exports = router;