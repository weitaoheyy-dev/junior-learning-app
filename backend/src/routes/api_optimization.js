const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// API调用优化路由

// 获取API使用统计
router.get('/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { period = 'week' } = req.query; // week, month, all
    
    let dateFilter = '';
    const params = [userId];
    
    if (period === 'week') {
      dateFilter = "AND ir.create_time >= datetime('now', '-7 days')";
    } else if (period === 'month') {
      dateFilter = "AND ir.create_time >= datetime('now', '-30 days')";
    }
    
    // 获取token消耗统计
    const tokenStats = db.prepare(`
      SELECT 
        COUNT(*) as total_calls,
        SUM(token_consume) as total_tokens,
        AVG(token_consume) as avg_tokens_per_call,
        MAX(token_consume) as max_tokens_per_call,
        MIN(token_consume) as min_tokens_per_call
      FROM interaction_record ir
      WHERE ir.user_id = ? ${dateFilter}
    `).get(...params);
    
    // 按学科统计
    const subjectStats = db.prepare(`
      SELECT 
        kp.subject,
        COUNT(*) as call_count,
        SUM(ir.token_consume) as total_tokens,
        AVG(ir.token_consume) as avg_tokens
      FROM interaction_record ir
      JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.user_id = ? ${dateFilter}
      GROUP BY kp.subject
    `).all(...params);
    
    // 按日期统计
    const dailyStats = db.prepare(`
      SELECT 
        DATE(ir.create_time) as date,
        COUNT(*) as call_count,
        SUM(ir.token_consume) as total_tokens
      FROM interaction_record ir
      WHERE ir.user_id = ? ${dateFilter}
      GROUP BY DATE(ir.create_time)
      ORDER BY date DESC
      LIMIT 30
    `).all(...params);
    
    res.json({
      success: true,
      data: {
        tokenStats,
        subjectStats,
        dailyStats,
        period
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取API使用统计失败',
      error: error.message
    });
  }
});

// 获取每日API调用限制
router.get('/limit', (req, res) => {
  try {
    const config = db.prepare(`
      SELECT config_value FROM system_config WHERE config_key = 'daily_api_limit'
    `).get();
    
    const limit = config ? parseInt(config.config_value) : 100;
    
    res.json({
      success: true,
      data: {
        dailyLimit: limit,
        description: '每日API调用上限'
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取API调用限制失败',
      error: error.message
    });
  }
});

// 设置每日API调用限制
router.put('/limit', (req, res) => {
  try {
    const { limit } = req.body;
    
    if (!limit || limit < 1 || limit > 1000) {
      return res.status(400).json({
        success: false,
        message: '调用限制必须在1-1000之间'
      });
    }
    
    // 更新或插入配置
    const existing = db.prepare(`
      SELECT * FROM system_config WHERE config_key = 'daily_api_limit'
    `).get();
    
    if (existing) {
      db.prepare(`
        UPDATE system_config SET config_value = ? WHERE config_key = 'daily_api_limit'
      `).run(limit.toString());
    } else {
      db.prepare(`
        INSERT INTO system_config (config_key, config_value) VALUES ('daily_api_limit', ?)
      `).run(limit.toString());
    }
    
    res.json({
      success: true,
      message: 'API调用限制已更新',
      data: {
        dailyLimit: limit
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '设置API调用限制失败',
      error: error.message
    });
  }
});

// 检查今日API调用次数
router.get('/usage/today/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const today = new Date().toISOString().split('T')[0];
    
    // 获取今日调用次数
    const todayUsage = db.prepare(`
      SELECT COUNT(*) as count
      FROM interaction_record
      WHERE user_id = ? AND DATE(create_time) = ?
    `).get(userId, today);
    
    // 获取调用限制
    const config = db.prepare(`
      SELECT config_value FROM system_config WHERE config_key = 'daily_api_limit'
    `).get();
    
    const limit = config ? parseInt(config.config_value) : 100;
    const used = todayUsage.count || 0;
    const remaining = Math.max(0, limit - used);
    
    res.json({
      success: true,
      data: {
        date: today,
        used,
        limit,
        remaining,
        exceeded: used >= limit
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取今日API使用情况失败',
      error: error.message
    });
  }
});

// 获取优化建议
router.get('/optimization/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 分析用户的API使用模式
    const usagePattern = db.prepare(`
      SELECT 
        AVG(token_consume) as avg_tokens,
        COUNT(*) as total_calls,
        SUM(CASE WHEN chain_break = 1 THEN 1 ELSE 0 END) as chain_break_calls,
        SUM(CASE WHEN used_fallback = 1 THEN 1 ELSE 0 END) as fallback_calls
      FROM interaction_record
      WHERE user_id = ?
    `).get(userId);
    
    const suggestions = [];
    
    // 基于分析结果生成优化建议
    if (usagePattern.avg_tokens > 150) {
      suggestions.push({
        type: 'token_reduction',
        message: '平均token消耗较高，建议使用更简洁的提问方式',
        priority: 'high'
      });
    }
    
    if (usagePattern.chain_break_calls > usagePattern.total_calls * 0.3) {
      suggestions.push({
        type: 'chain_break_reduction',
        message: '断链次数较多，建议在推导前先梳理思路',
        priority: 'medium'
      });
    }
    
    if (usagePattern.fallback_calls > usagePattern.total_calls * 0.2) {
      suggestions.push({
        type: 'fallback_reduction',
        message: '系统响应降级较多，建议检查网络连接或API配置',
        priority: 'medium'
      });
    }
    
    // 获取高频知识点
    const frequentKps = db.prepare(`
      SELECT kp.kp_name, COUNT(*) as call_count
      FROM interaction_record ir
      JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.user_id = ?
      GROUP BY ir.kp_id
      ORDER BY call_count DESC
      LIMIT 5
    `).all(userId);
    
    if (frequentKps.length > 0) {
      suggestions.push({
        type: 'frequent_topics',
        message: '高频练习知识点',
        data: frequentKps,
        priority: 'low'
      });
    }
    
    res.json({
      success: true,
      data: {
        usagePattern,
        suggestions
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取优化建议失败',
      error: error.message
    });
  }
});

module.exports = router;