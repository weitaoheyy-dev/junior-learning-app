const express = require('express');
const router = express.Router();
const { db } = require('../db/init');
const crypto = require('crypto');

// 家长仪表盘路由

// 默认家长密码（使用SHA256加密存储）
const DEFAULT_PARENT_PASSWORD_HASH = crypto.createHash('sha256').update('parent123').digest('hex');

// 密码验证中间件
function verifyParentPassword(req, res, next) {
  const { parentPassword } = req.headers;
  
  if (!parentPassword) {
    return res.status(401).json({
      success: false,
      message: '请提供家长密码'
    });
  }
  
  const passwordHash = crypto.createHash('sha256').update(parentPassword).digest('hex');
  
  // 获取存储的密码hash
  const config = db.prepare(`
    SELECT config_value FROM system_config WHERE config_key = 'parent_password_hash'
  `).get();
  
  const storedHash = config ? config.config_value : DEFAULT_PARENT_PASSWORD_HASH;
  
  if (passwordHash !== storedHash) {
    return res.status(403).json({
      success: false,
      message: '家长密码错误'
    });
  }
  
  next();
}

// 验证家长密码
router.post('/verify', (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password) {
      return res.status(400).json({
        success: false,
        message: '请输入密码'
      });
    }
    
    const passwordHash = crypto.createHash('sha256').update(password).digest('hex');
    
    // 获取存储的密码hash
    const config = db.prepare(`
      SELECT config_value FROM system_config WHERE config_key = 'parent_password_hash'
    `).get();
    
    const storedHash = config ? config.config_value : DEFAULT_PARENT_PASSWORD_HASH;
    
    if (passwordHash === storedHash) {
      res.json({
        success: true,
        message: '密码验证成功'
      });
    } else {
      res.status(403).json({
        success: false,
        message: '密码错误'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '密码验证失败',
      error: error.message
    });
  }
});

// 修改家长密码
router.put('/password', verifyParentPassword, (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    
    if (!oldPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: '请提供旧密码和新密码'
      });
    }
    
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: '新密码长度不能少于6位'
      });
    }
    
    const oldHash = crypto.createHash('sha256').update(oldPassword).digest('hex');
    const newHash = crypto.createHash('sha256').update(newPassword).digest('hex');
    
    // 验证旧密码
    const config = db.prepare(`
      SELECT config_value FROM system_config WHERE config_key = 'parent_password_hash'
    `).get();
    
    const storedHash = config ? config.config_value : DEFAULT_PARENT_PASSWORD_HASH;
    
    if (oldHash !== storedHash) {
      return res.status(403).json({
        success: false,
        message: '旧密码错误'
      });
    }
    
    // 更新密码
    if (config) {
      db.prepare(`
        UPDATE system_config SET config_value = ? WHERE config_key = 'parent_password_hash'
      `).run(newHash);
    } else {
      db.prepare(`
        INSERT INTO system_config (config_key, config_value) VALUES ('parent_password_hash', ?)
      `).run(newHash);
    }
    
    res.json({
      success: true,
      message: '密码修改成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '密码修改失败',
      error: error.message
    });
  }
});

// 获取今日学习报告
router.get('/today/:userId', verifyParentPassword, (req, res) => {
  try {
    const { userId } = req.params;
    const today = new Date().toISOString().split('T')[0];
    
    // 获取今日学习统计
    const todayStats = db.prepare(`
      SELECT 
        COUNT(DISTINCT ir.session_id) as session_count,
        COUNT(ir.record_id) as interaction_count,
        SUM(ir.is_correct) as correct_count,
        SUM(ir.token_consume) as token_consume
      FROM interaction_record ir
      WHERE ir.user_id = ? AND DATE(ir.create_time) = ?
    `).get(userId, today);
    
    // 获取今日各学科学习情况
    const subjectStats = db.prepare(`
      SELECT 
        kp.subject,
        COUNT(DISTINCT ir.session_id) as session_count,
        COUNT(ir.record_id) as interaction_count,
        SUM(ir.is_correct) as correct_count
      FROM interaction_record ir
      JOIN knowledge_point kp ON ir.kp_id = kp.kp_id
      WHERE ir.user_id = ? AND DATE(ir.create_time) = ?
      GROUP BY kp.subject
    `).all(userId, today);
    
    // 计算正确率变化（与昨天对比）
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    
    const yesterdayStats = db.prepare(`
      SELECT 
        COUNT(ir.record_id) as interaction_count,
        SUM(ir.is_correct) as correct_count
      FROM interaction_record ir
      WHERE ir.user_id = ? AND DATE(ir.create_time) = ?
    `).get(userId, yesterdayStr);
    
    const todayAccuracy = todayStats.interaction_count > 0 
      ? ((todayStats.correct_count / todayStats.interaction_count) * 100).toFixed(2)
      : 0;
    
    const yesterdayAccuracy = yesterdayStats && yesterdayStats.interaction_count > 0
      ? ((yesterdayStats.correct_count / yesterdayStats.interaction_count) * 100).toFixed(2)
      : 0;
    
    const accuracyChange = (todayAccuracy - yesterdayAccuracy).toFixed(2);
    
    res.json({
      success: true,
      data: {
        date: today,
        totalSessions: todayStats.session_count || 0,
        totalInteractions: todayStats.interaction_count || 0,
        correctCount: todayStats.correct_count || 0,
        accuracy: todayAccuracy,
        accuracyChange,
        tokenConsume: todayStats.token_consume || 0,
        subjectStats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取今日学习报告失败',
      error: error.message
    });
  }
});

// 获取本周整体概览
router.get('/week/:userId', verifyParentPassword, (req, res) => {
  try {
    const { userId } = req.params;
    
    // 计算本周日期范围
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    
    // 获取本周学习天数
    const learningDays = db.prepare(`
      SELECT COUNT(DISTINCT DATE(create_time)) as days
      FROM interaction_record
      WHERE user_id = ? AND DATE(create_time) >= ? AND DATE(create_time) <= ?
    `).get(userId, weekStart.toISOString().split('T')[0], weekEnd.toISOString().split('T')[0]);
    
    // 获取本周正确率趋势
    const dailyTrend = db.prepare(`
      SELECT 
        DATE(ir.create_time) as date,
        COUNT(ir.record_id) as interaction_count,
        SUM(ir.is_correct) as correct_count
      FROM interaction_record ir
      WHERE ir.user_id = ? AND DATE(ir.create_time) >= ? AND DATE(ir.create_time) <= ?
      GROUP BY DATE(ir.create_time)
      ORDER BY date ASC
    `).all(userId, weekStart.toISOString().split('T')[0], weekEnd.toISOString().split('T')[0]);
    
    // 获取新增掌握的知识点
    const newMastered = db.prepare(`
      SELECT kp.kp_name, kp.subject, kp.chapter, aa.update_time
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone = 'comfort' 
        AND DATE(aa.update_time) >= ? AND DATE(aa.update_time) <= ?
      ORDER BY aa.update_time DESC
    `).all(userId, weekStart.toISOString().split('T')[0], weekEnd.toISOString().split('T')[0]);
    
    // 获取薄弱知识点
    const weakPoints = db.prepare(`
      SELECT kp.kp_name, kp.subject, kp.chapter, aa.correct_rate, aa.ability_zone
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone IN ('panic', 'zpd')
      ORDER BY aa.correct_rate ASC
      LIMIT 5
    `).all(userId);
    
    res.json({
      success: true,
      data: {
        weekRange: {
          start: weekStart.toISOString().split('T')[0],
          end: weekEnd.toISOString().split('T')[0]
        },
        learningDays: learningDays.days || 0,
        dailyTrend,
        newMastered,
        weakPoints
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取本周概览失败',
      error: error.message
    });
  }
});

// 获取成长预警
router.get('/warnings/:userId', verifyParentPassword, (req, res) => {
  try {
    const { userId } = req.params;
    const warnings = [];
    
    // 检查是否长期停留在舒适区
    const comfortZoneKps = db.prepare(`
      SELECT kp.kp_name, kp.subject, aa.correct_rate, aa.update_time
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone = 'comfort' AND aa.correct_rate >= 95
      ORDER BY aa.update_time DESC
    `).all(userId);
    
    if (comfortZoneKps.length >= 3) {
      warnings.push({
        type: 'comfort_zone',
        level: 'medium',
        message: `有${comfortZoneKps.length}个知识点掌握度超过95%，建议尝试更有挑战的题目`,
        details: comfortZoneKps.slice(0, 3)
      });
    }
    
    // 检查是否频繁进入恐慌区
    const panicZoneKps = db.prepare(`
      SELECT kp.kp_name, kp.subject, aa.correct_rate
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone = 'panic'
      ORDER BY aa.correct_rate ASC
    `).all(userId);
    
    if (panicZoneKps.length >= 2) {
      warnings.push({
        type: 'panic_zone',
        level: 'high',
        message: `有${panicZoneKps.length}个知识点掌握度低于40%，建议从基础开始练习`,
        details: panicZoneKps.slice(0, 3)
      });
    }
    
    // 检查学习中断（超过3天未学习）
    const lastActivity = db.prepare(`
      SELECT MAX(create_time) as last_time
      FROM interaction_record
      WHERE user_id = ?
    `).get(userId);
    
    if (lastActivity && lastActivity.last_time) {
      const lastDate = new Date(lastActivity.last_time);
      const daysSince = Math.floor((new Date() - lastDate) / (1000 * 60 * 60 * 24));
      
      if (daysSince >= 3) {
        warnings.push({
          type: 'inactive',
          level: 'high',
          message: `已连续${daysSince}天未学习，建议保持学习习惯`,
          lastActivity: lastActivity.last_time
        });
      }
    }
    
    // 检查断链次数较多
    const chainBreakKps = db.prepare(`
      SELECT kp.kp_name, kp.subject, aa.chain_break_times
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.chain_break_times >= 5
      ORDER BY aa.chain_break_times DESC
      LIMIT 3
    `).all(userId);
    
    if (chainBreakKps.length > 0) {
      warnings.push({
        type: 'chain_break',
        level: 'medium',
        message: '部分知识点断链次数较多，建议加强逻辑推导训练',
        details: chainBreakKps
      });
    }
    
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
      message: '获取成长预警失败',
      error: error.message
    });
  }
});

// 获取最近发展区成长地图
router.get('/zpd-map/:userId', verifyParentPassword, (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取所有学科的能力评估
    const subjects = ['mathematics', 'english', 'chinese', 'history', 'politics'];
    const subjectNames = {
      mathematics: '数学',
      english: '英语',
      chinese: '语文',
      history: '历史',
      politics: '道法'
    };
    
    const zpdMap = [];
    
    subjects.forEach(subject => {
      const assessments = db.prepare(`
        SELECT aa.*, kp.kp_name, kp.chapter
        FROM ability_assessment aa
        JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
        WHERE aa.user_id = ? AND kp.subject = ?
        ORDER BY aa.correct_rate DESC
      `).all(userId, subject);
      
      const subjectData = {
        subject,
        subjectName: subjectNames[subject],
        comfort: assessments.filter(a => a.ability_zone === 'comfort'),
        zpd: assessments.filter(a => a.ability_zone === 'zpd'),
        panic: assessments.filter(a => a.ability_zone === 'panic'),
        total: assessments.length
      };
      
      zpdMap.push(subjectData);
    });
    
    res.json({
      success: true,
      data: zpdMap
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取最近发展区地图失败',
      error: error.message
    });
  }
});

module.exports = router;