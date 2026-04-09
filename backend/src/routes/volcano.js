const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 获取特定会话的下一步AI响应
router.post('/:sessionId/next-step', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { step, context = {} } = req.body;
    
    // 验证会话是否存在
    const session = db.prepare('SELECT * FROM session WHERE session_id = ?').get(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    // 验证步骤是否有效
    const validSteps = ['pending', 'pre_check', 'reverse_deduction', 'forward_deduction', 'model_summary', 'finished', 'chain_break_guidance', 'flow_adjustment'];
    if (!validSteps.includes(step)) {
      return res.status(400).json({
        success: false,
        message: `无效的步骤类型: ${step}`
      });
    }
    
    // 调用火山引擎服务生成AI响应
    const { generateAiResponse } = require('../services/volcanoService');
    const result = await generateAiResponse(sessionId, step, {
      ...context,
      sessionId
    });
    
    if (result.success) {
      // 记录交互
      const { recordInteraction } = require('./interactions');
      // 这里我们只返回AI响应，实际的交互记录应该由调用方处理
      
      res.json({
        success: true,
        data: {
          aiResponse: result.response,
          step,
          tokenConsume: result.tokenConsume,
          usedFallback: result.usedFallback,
          timestamp: result.timestamp
        }
      });
    } else {
      res.status(500).json({
        success: false,
        message: '生成AI响应失败',
        error: result.error
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '处理AI请求失败',
      error: error.message
    });
  }
});

// 测试火山引擎连接
router.get('/test', (req, res) => {
  try {
    const { loadVolcConfig } = require('../services/volcanoService');
    const config = loadVolcConfig();
    
    if (!config.apiKey) {
      return res.json({
        success: false,
        message: '火山引擎API Key未配置',
        configured: false
      });
    }
    
    // 这里可以添加实际的连接测试
    res.json({
      success: true,
      message: '火山引擎配置已加载',
      configured: true,
      data: {
        apiUrl: config.apiUrl,
        model: config.model,
        hasApiKey: !!config.apiKey
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '测试火山引擎连接失败',
      error: error.message
    });
  }
});

// 获取可用的知识点列表（用于前端下拉选择等）
router.get('/knowledge-points', (req, res) => {
  try {
    const kps = db.prepare(`
      SELECT kp_id, kp_name, chapter
      FROM knowledge_point
      WHERE subject = 'mathematics' AND grade = 'seventh_grade'
      ORDER BY kp_id
    `).all();
    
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

module.exports = router;