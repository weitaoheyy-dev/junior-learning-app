const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');

// 配置文件路径
const CONFIG_PATH = path.resolve(__dirname, '../../config.json');

// 默认配置
const DEFAULT_CONFIG = {
  apiKey: '',
  backendUrl: 'http://localhost:3000',
  dailyLimit: 100
};

// 读取配置
function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const data = fs.readFileSync(CONFIG_PATH, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading config:', error);
  }
  return DEFAULT_CONFIG;
}

// 保存配置
function saveConfig(config) {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
    return true;
  } catch (error) {
    console.error('Error saving config:', error);
    return false;
  }
}

// 获取配置
router.get('/', (req, res) => {
  const config = loadConfig();
  res.json({
    success: true,
    data: config
  });
});

// 更新配置
router.put('/', (req, res) => {
  try {
    const { apiKey, backendUrl, dailyLimit } = req.body;
    
    // 基本验证
    if (!apiKey || !backendUrl) {
      return res.status(400).json({
        success: false,
        message: 'API Key和后端地址不能为空'
      });
    }
    
    const config = {
      apiKey: apiKey.trim(),
      backendUrl: backendUrl.trim(),
      dailyLimit: dailyLimit || 100
    };
    
    if (saveConfig(config)) {
      res.json({
        success: true,
        message: '配置保存成功',
        data: config
      });
    } else {
      res.status(500).json({
        success: false,
        message: '配置保存失败'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '服务器错误',
      error: error.message
    });
  }
});

// 测试配置
router.post('/test', (req, res) => {
  const config = loadConfig();
  
  // 这里应该实际测试与豆包API的连接
  // 暂时返回模拟结果
  if (!config.apiKey) {
    return res.json({
      success: false,
      message: 'API Key未配置'
    });
  }
  
  // 模拟测试结果
  setTimeout(() => {
    res.json({
      success: true,
      message: '配置测试成功（模拟）',
      data: {
        apiKeyValid: !!config.apiKey,
        backendReachable: true
      }
    });
  }, 1000);
});

module.exports = router;