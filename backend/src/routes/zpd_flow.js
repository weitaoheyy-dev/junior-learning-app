const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 最近发展区与心流算法优化路由

// 获取个性化ZPD配置
router.get('/zpd-config/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取用户的个性化配置
    const config = db.prepare(`
      SELECT config_value FROM system_config 
      WHERE config_key = ?
    `).get(`zpd_config_${userId}`);
    
    // 默认配置
    const defaultConfig = {
      comfortThreshold: 85, // 舒适区阈值
      panicThreshold: 40, // 恐慌区阈值
      chainBreakLimit: 3, // 断链次数限制
      attentionSpan: 15, // 注意力周期（分钟）
      challengeIncrement: 5, // 挑战提升幅度
      supportDecrement: 10 // 支持降低幅度
    };
    
    const userConfig = config ? JSON.parse(config.config_value) : defaultConfig;
    
    res.json({
      success: true,
      data: userConfig
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取ZPD配置失败',
      error: error.message
    });
  }
});

// 更新个性化ZPD配置
router.put('/zpd-config/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const config = req.body;
    
    // 验证配置参数
    if (config.comfortThreshold < 60 || config.comfortThreshold > 100) {
      return res.status(400).json({
        success: false,
        message: '舒适区阈值必须在60-100之间'
      });
    }
    
    if (config.panicThreshold < 20 || config.panicThreshold > 60) {
      return res.status(400).json({
        success: false,
        message: '恐慌区阈值必须在20-60之间'
      });
    }
    
    if (config.comfortThreshold <= config.panicThreshold) {
      return res.status(400).json({
        success: false,
        message: '舒适区阈值必须大于恐慌区阈值'
      });
    }
    
    // 更新或插入配置
    const existing = db.prepare(`
      SELECT * FROM system_config WHERE config_key = ?
    `).get(`zpd_config_${userId}`);
    
    if (existing) {
      db.prepare(`
        UPDATE system_config SET config_value = ? WHERE config_key = ?
      `).run(JSON.stringify(config), `zpd_config_${userId}`);
    } else {
      db.prepare(`
        INSERT INTO system_config (config_key, config_value) VALUES (?, ?)
      `).run(`zpd_config_${userId}`, JSON.stringify(config));
    }
    
    res.json({
      success: true,
      message: 'ZPD配置已更新',
      data: config
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新ZPD配置失败',
      error: error.message
    });
  }
});

// 获取用户学习节奏分析
router.get('/learning-rhythm/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 分析用户的学习时间分布
    const timeDistribution = db.prepare(`
      SELECT 
        CAST(strftime('%H', create_time) AS INTEGER) as hour,
        COUNT(*) as interaction_count,
        AVG(is_correct) as accuracy
      FROM interaction_record
      WHERE user_id = ?
      GROUP BY hour
      ORDER BY hour
    `).all(userId);
    
    // 找出最佳学习时段
    let bestHour = 9; // 默认上午9点
    let bestAccuracy = 0;
    
    timeDistribution.forEach(td => {
      if (td.accuracy > bestAccuracy && td.interaction_count >= 3) {
        bestAccuracy = td.accuracy;
        bestHour = td.hour;
      }
    });
    
    // 分析学习持续时间
    const sessionDurations = db.prepare(`
      SELECT 
        s.session_id,
        MIN(ir.create_time) as start_time,
        MAX(ir.create_time) as end_time,
        COUNT(ir.record_id) as interaction_count
      FROM session s
      JOIN interaction_record ir ON s.session_id = ir.session_id
      WHERE s.user_id = ?
      GROUP BY s.session_id
      HAVING interaction_count >= 2
    `).all(userId);
    
    let avgDuration = 15; // 默认15分钟
    if (sessionDurations.length > 0) {
      const totalMinutes = sessionDurations.reduce((sum, sd) => {
        const start = new Date(sd.start_time);
        const end = new Date(sd.end_time);
        return sum + (end - start) / (1000 * 60);
      }, 0);
      avgDuration = Math.round(totalMinutes / sessionDurations.length);
    }
    
    // 分析学习频率
    const learningFrequency = db.prepare(`
      SELECT 
        DATE(create_time) as date,
        COUNT(*) as interaction_count
      FROM interaction_record
      WHERE user_id = ? AND create_time >= datetime('now', '-30 days')
      GROUP BY DATE(create_time)
    `).all(userId);
    
    const activeDays = learningFrequency.length;
    const avgDailyInteractions = learningFrequency.length > 0
      ? learningFrequency.reduce((sum, lf) => sum + lf.interaction_count, 0) / learningFrequency.length
      : 0;
    
    const rhythmAnalysis = {
      bestLearningHour: bestHour,
      bestAccuracy: Math.round(bestAccuracy * 100),
      avgSessionDuration: avgDuration,
      activeDaysLast30: activeDays,
      avgDailyInteractions: Math.round(avgDailyInteractions),
      recommendedSessionLength: Math.min(30, Math.max(10, avgDuration)),
      timeDistribution
    };
    
    res.json({
      success: true,
      data: rhythmAnalysis
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习节奏分析失败',
      error: error.message
    });
  }
});

// 获取心流状态评估
router.get('/flow-assessment/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取最近的交互数据
    const recentInteractions = db.prepare(`
      SELECT 
        ir.*,
        kp.subject,
        kp.kp_name
      FROM interaction_record ir
      LEFT JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.user_id = ?
      ORDER BY ir.create_time DESC
      LIMIT 50
    `).all(userId);
    
    // 计算心流指标
    let flowScore = 50; // 基础分
    let consecutiveCorrect = 0;
    let consecutiveChainBreaks = 0;
    let difficultyTrend = 0;
    
    recentInteractions.forEach((interaction, index) => {
      if (interaction.is_correct) {
        consecutiveCorrect++;
        consecutiveChainBreaks = 0;
        flowScore += 2;
      } else {
        consecutiveCorrect = 0;
        if (interaction.chain_break) {
          consecutiveChainBreaks++;
          flowScore -= 5;
        }
      }
      
      // 难度趋势（正确率变化）
      if (index < recentInteractions.length - 1) {
        const nextInteraction = recentInteractions[index + 1];
        if (interaction.is_correct && !nextInteraction.is_correct) {
          difficultyTrend++; // 变难了
        } else if (!interaction.is_correct && nextInteraction.is_correct) {
          difficultyTrend--; // 变简单了
        }
      }
    });
    
    // 限制分数范围
    flowScore = Math.max(0, Math.min(100, flowScore));
    
    // 判断心流状态
    let flowState = 'balanced';
    let suggestion = '';
    
    if (flowScore >= 70 && consecutiveCorrect >= 3) {
      flowState = 'in_flow';
      suggestion = '学习状态很好，可以尝试更有挑战的题目';
    } else if (flowScore <= 30 || consecutiveChainBreaks >= 2) {
      flowState = 'anxious';
      suggestion = '当前题目可能较难，建议拆解为更小的步骤';
    } else if (flowScore >= 50 && flowScore < 70) {
      flowState = 'engaged';
      suggestion = '学习状态良好，继续保持';
    } else {
      flowState = 'bored';
      suggestion = '可以尝试新类型的问题，保持学习兴趣';
    }
    
    const assessment = {
      flowScore,
      flowState,
      consecutiveCorrect,
      consecutiveChainBreaks,
      difficultyTrend: difficultyTrend > 0 ? 'increasing' : difficultyTrend < 0 ? 'decreasing' : 'stable',
      suggestion,
      evaluatedAt: new Date().toISOString()
    };
    
    res.json({
      success: true,
      data: assessment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取心流状态评估失败',
      error: error.message
    });
  }
});

// 获取个性化推荐
router.get('/personalized-recommendation/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取用户的ZPD配置
    const config = db.prepare(`
      SELECT config_value FROM system_config 
      WHERE config_key = ?
    `).get(`zpd_config_${userId}`);
    
    const zpdConfig = config ? JSON.parse(config.config_value) : {
      comfortThreshold: 85,
      panicThreshold: 40
    };
    
    // 获取用户各知识点的状态
    const kpStatus = db.prepare(`
      SELECT 
        aa.*,
        kp.kp_name,
        kp.subject,
        kp.chapter
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ?
      ORDER BY aa.correct_rate ASC
    `).all(userId);
    
    // 分类知识点
    const recommendations = {
      challenge: [], // 需要挑战（舒适区）
      practice: [], // 需要练习（ZPD区）
      support: [] // 需要支持（恐慌区）
    };
    
    kpStatus.forEach(kp => {
      if (kp.correct_rate >= zpdConfig.comfortThreshold) {
        recommendations.challenge.push({
          kpId: kp.kp_id,
          kpName: kp.kp_name,
          subject: kp.subject,
          correctRate: kp.correct_rate,
          suggestion: '可以尝试更有挑战的变式题'
        });
      } else if (kp.correct_rate < zpdConfig.panicThreshold) {
        recommendations.support.push({
          kpId: kp.kp_id,
          kpName: kp.kp_name,
          subject: kp.subject,
          correctRate: kp.correct_rate,
          suggestion: '建议从基础题目开始，逐步建立信心'
        });
      } else {
        recommendations.practice.push({
          kpId: kp.kp_id,
          kpName: kp.kp_name,
          subject: kp.subject,
          correctRate: kp.correct_rate,
          suggestion: '在ZPD区间内练习，保持成长节奏'
        });
      }
    });
    
    // 获取学习节奏分析
    const timeDistribution = db.prepare(`
      SELECT 
        CAST(strftime('%H', create_time) AS INTEGER) as hour,
        COUNT(*) as count
      FROM interaction_record
      WHERE user_id = ?
      GROUP BY hour
      ORDER BY count DESC
      LIMIT 3
    `).all(userId);
    
    const bestHours = timeDistribution.map(td => td.hour);
    
    res.json({
      success: true,
      data: {
        recommendations,
        bestLearningHours: bestHours,
        zpdConfig,
        totalKps: kpStatus.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取个性化推荐失败',
      error: error.message
    });
  }
});

module.exports = router;