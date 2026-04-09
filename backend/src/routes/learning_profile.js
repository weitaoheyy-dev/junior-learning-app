const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 学情画像系统路由

// 获取用户全学科能力雷达图数据
router.get('/radar/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取各学科的能力评估
    const subjects = ['mathematics', 'english', 'chinese', 'history', 'politics'];
    const subjectNames = {
      mathematics: '数学',
      english: '英语',
      chinese: '语文',
      history: '历史',
      politics: '道法'
    };
    
    const radarData = [];
    
    subjects.forEach(subject => {
      const assessments = db.prepare(`
        SELECT aa.ability_zone, aa.correct_rate
        FROM ability_assessment aa
        JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
        WHERE aa.user_id = ? AND kp.subject = ?
      `).all(userId, subject);
      
      if (assessments.length > 0) {
        // 计算平均正确率
        const avgCorrectRate = assessments.reduce((sum, a) => sum + a.correct_rate, 0) / assessments.length;
        
        // 计算能力区间分布
        const zoneDistribution = {
          comfort: assessments.filter(a => a.ability_zone === 'comfort').length,
          zpd: assessments.filter(a => a.ability_zone === 'zpd').length,
          panic: assessments.filter(a => a.ability_zone === 'panic').length
        };
        
        radarData.push({
          subject,
          subjectName: subjectNames[subject],
          avgCorrectRate: Math.round(avgCorrectRate * 100) / 100,
          totalKnowledgePoints: assessments.length,
          zoneDistribution
        });
      }
    });
    
    res.json({
      success: true,
      data: {
        radarData,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取雷达图数据失败',
      error: error.message
    });
  }
});

// 获取用户学习趋势数据
router.get('/trend/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { days = 30 } = req.query;
    
    // 计算日期范围
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - parseInt(days));
    
    // 获取每日学习数据
    const dailyData = db.prepare(`
      SELECT 
        DATE(ir.create_time) as date,
        COUNT(DISTINCT ir.session_id) as session_count,
        COUNT(ir.record_id) as interaction_count,
        SUM(ir.is_correct) as correct_count,
        AVG(ir.token_consume) as avg_token
      FROM interaction_record ir
      WHERE ir.user_id = ? AND ir.create_time >= ?
      GROUP BY DATE(ir.create_time)
      ORDER BY date ASC
    `).all(userId, startDate.toISOString());
    
    // 计算趋势指标
    const trendAnalysis = {
      totalDays: dailyData.length,
      totalSessions: dailyData.reduce((sum, d) => sum + d.session_count, 0),
      totalInteractions: dailyData.reduce((sum, d) => sum + d.interaction_count, 0),
      totalCorrect: dailyData.reduce((sum, d) => sum + d.correct_count, 0),
      avgDailySessions: dailyData.length > 0 
        ? (dailyData.reduce((sum, d) => sum + d.session_count, 0) / dailyData.length).toFixed(2)
        : 0
    };
    
    // 计算正确率趋势
    if (trendAnalysis.totalInteractions > 0) {
      trendAnalysis.overallAccuracy = ((trendAnalysis.totalCorrect / trendAnalysis.totalInteractions) * 100).toFixed(2);
    } else {
      trendAnalysis.overallAccuracy = 0;
    }
    
    res.json({
      success: true,
      data: {
        dailyData,
        trendAnalysis,
        period: {
          startDate: startDate.toISOString().split('T')[0],
          endDate: endDate.toISOString().split('T')[0],
          days: parseInt(days)
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习趋势失败',
      error: error.message
    });
  }
});

// 获取薄弱知识点预警
router.get('/warnings/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取所有能力评估
    const assessments = db.prepare(`
      SELECT aa.*, kp.kp_name, kp.chapter, kp.subject
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ?
      ORDER BY aa.correct_rate ASC
    `).all(userId);
    
    const warnings = [];
    
    // 检查恐慌区知识点
    assessments.forEach(a => {
      if (a.ability_zone === 'panic') {
        warnings.push({
          type: 'panic_zone',
          level: 'high',
          subject: a.subject,
          kpName: a.kp_name,
          chapter: a.chapter,
          correctRate: a.correct_rate,
          message: `${a.kp_name}掌握度较低，建议从基础开始练习`
        });
      }
    });
    
    // 检查舒适区知识点（可能无聊）
    assessments.forEach(a => {
      if (a.ability_zone === 'comfort' && a.correct_rate >= 95) {
        warnings.push({
          type: 'comfort_zone',
          level: 'low',
          subject: a.subject,
          kpName: a.kp_name,
          chapter: a.chapter,
          correctRate: a.correct_rate,
          message: `${a.kp_name}掌握很好，可以尝试更有挑战的题目`
        });
      }
    });
    
    // 检查断链次数较多的知识点
    assessments.forEach(a => {
      if (a.chain_break_times >= 5) {
        warnings.push({
          type: 'chain_break',
          level: 'medium',
          subject: a.subject,
          kpName: a.kp_name,
          chapter: a.chapter,
          chainBreakTimes: a.chain_break_times,
          message: `${a.kp_name}断链次数较多，建议加强逻辑推导训练`
        });
      }
    });
    
    // 检查长时间未学习的知识点（超过7天）
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    
    assessments.forEach(a => {
      if (new Date(a.update_time) < oneWeekAgo) {
        warnings.push({
          type: 'inactive',
          level: 'medium',
          subject: a.subject,
          kpName: a.kp_name,
          chapter: a.chapter,
          lastUpdate: a.update_time,
          message: `${a.kp_name}已超过一周未学习，建议复习巩固`
        });
      }
    });
    
    // 按预警级别排序
    const levelOrder = { high: 0, medium: 1, low: 2 };
    warnings.sort((a, b) => levelOrder[a.level] - levelOrder[b.level]);
    
    res.json({
      success: true,
      data: {
        warnings,
        total: warnings.length,
        byLevel: {
          high: warnings.filter(w => w.level === 'high').length,
          medium: warnings.filter(w => w.level === 'medium').length,
          low: warnings.filter(w => w.level === 'low').length
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取薄弱知识点预警失败',
      error: error.message
    });
  }
});

// 获取学习报告
router.get('/report/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { period = 'week' } = req.query; // week, month, all
    
    // 计算日期范围
    let startDate = new Date();
    if (period === 'week') {
      startDate.setDate(startDate.getDate() - 7);
    } else if (period === 'month') {
      startDate.setDate(startDate.getDate() - 30);
    } else {
      startDate = new Date(0); // 所有时间
    }
    
    // 获取各学科学习统计
    const subjects = ['mathematics', 'english', 'chinese', 'history', 'politics'];
    const subjectNames = {
      mathematics: '数学',
      english: '英语',
      chinese: '语文',
      history: '历史',
      politics: '道法'
    };
    
    const subjectStats = [];
    
    subjects.forEach(subject => {
      const stats = db.prepare(`
        SELECT 
          COUNT(DISTINCT ir.session_id) as session_count,
          COUNT(ir.record_id) as interaction_count,
          SUM(ir.is_correct) as correct_count
        FROM interaction_record ir
        JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
        WHERE ir.user_id = ? AND kp.subject = ? AND ir.create_time >= ?
      `).all(userId, subject, startDate.toISOString());
      
      if (stats[0].interaction_count > 0) {
        subjectStats.push({
          subject,
          subjectName: subjectNames[subject],
          sessionCount: stats[0].session_count,
          interactionCount: stats[0].interaction_count,
          correctCount: stats[0].correct_count,
          accuracy: ((stats[0].correct_count / stats[0].interaction_count) * 100).toFixed(2)
        });
      }
    });
    
    // 获取新增掌握的知识点
    const newMastered = db.prepare(`
      SELECT kp.kp_name, kp.subject, kp.chapter
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone = 'comfort' AND aa.update_time >= ?
      ORDER BY aa.update_time DESC
    `).all(userId, startDate.toISOString());
    
    // 获取薄弱知识点
    const weakPoints = db.prepare(`
      SELECT kp.kp_name, kp.subject, kp.chapter, aa.correct_rate
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone = 'panic'
      ORDER BY aa.correct_rate ASC
      LIMIT 5
    `).all(userId);
    
    res.json({
      success: true,
      data: {
        period,
        subjectStats,
        newMastered,
        weakPoints,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习报告失败',
      error: error.message
    });
  }
});

module.exports = router;