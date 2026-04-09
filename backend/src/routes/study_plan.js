const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 学习计划系统路由

// 创建学习计划
router.post('/', (req, res) => {
  try {
    const { userId, planName, durationMinutes, subjects, scheduleType, startDate, endDate } = req.body;
    
    if (!userId || !planName || !durationMinutes) {
      return res.status(400).json({
        success: false,
        message: '用户ID、计划名称和时长不能为空'
      });
    }
    
    if (durationMinutes < 5 || durationMinutes > 180) {
      return res.status(400).json({
        success: false,
        message: '学习时长必须在5-180分钟之间'
      });
    }
    
    const insertPlan = db.prepare(`
      INSERT INTO study_plan 
      (user_id, plan_name, duration_minutes, subjects, schedule_type, start_date, end_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
    `);
    
    const subjectsJson = subjects ? JSON.stringify(subjects) : '[]';
    const result = insertPlan.run(
      userId,
      planName,
      durationMinutes,
      subjectsJson,
      scheduleType || 'custom',
      startDate || new Date().toISOString().split('T')[0],
      endDate
    );
    
    res.json({
      success: true,
      message: '学习计划创建成功',
      data: {
        planId: result.lastInsertRowid,
        planName,
        durationMinutes,
        scheduleType: scheduleType || 'custom'
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建学习计划失败',
      error: error.message
    });
  }
});

// 获取用户的学习计划列表
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { status } = req.query;
    
    let query = 'SELECT * FROM study_plan WHERE user_id = ?';
    const params = [userId];
    
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    
    query += ' ORDER BY create_time DESC';
    
    const plans = db.prepare(query).all(...params);
    
    // 解析JSON字段
    plans.forEach(plan => {
      plan.subjects = plan.subjects ? JSON.parse(plan.subjects) : [];
    });
    
    res.json({
      success: true,
      data: plans
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习计划列表失败',
      error: error.message
    });
  }
});

// 获取单个学习计划详情
router.get('/:planId', (req, res) => {
  try {
    const { planId } = req.params;
    
    const plan = db.prepare('SELECT * FROM study_plan WHERE plan_id = ?').get(planId);
    
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: '学习计划不存在'
      });
    }
    
    // 解析JSON字段
    plan.subjects = plan.subjects ? JSON.parse(plan.subjects) : [];
    
    // 获取计划的学习记录
    const records = db.prepare(`
      SELECT * FROM study_record 
      WHERE plan_id = ? 
      ORDER BY study_date DESC
    `).all(planId);
    
    res.json({
      success: true,
      data: {
        plan,
        records
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习计划详情失败',
      error: error.message
    });
  }
});

// 更新学习计划
router.put('/:planId', (req, res) => {
  try {
    const { planId } = req.params;
    const { planName, durationMinutes, subjects, status } = req.body;
    
    const updatePlan = db.prepare(`
      UPDATE study_plan 
      SET plan_name = COALESCE(?, plan_name),
          duration_minutes = COALESCE(?, duration_minutes),
          subjects = COALESCE(?, subjects),
          status = COALESCE(?, status),
          update_time = CURRENT_TIMESTAMP
      WHERE plan_id = ?
    `);
    
    const subjectsJson = subjects ? JSON.stringify(subjects) : null;
    const result = updatePlan.run(planName, durationMinutes, subjectsJson, status, planId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '学习计划更新成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '学习计划不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新学习计划失败',
      error: error.message
    });
  }
});

// 删除学习计划
router.delete('/:planId', (req, res) => {
  try {
    const { planId } = req.params;
    
    const result = db.prepare('DELETE FROM study_plan WHERE plan_id = ?').run(planId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '学习计划删除成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '学习计划不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除学习计划失败',
      error: error.message
    });
  }
});

// 记录学习记录
router.post('/:planId/record', (req, res) => {
  try {
    const { planId } = req.params;
    const { subject, durationMinutes, kpId, sessionId, score } = req.body;
    
    // 验证计划是否存在
    const plan = db.prepare('SELECT * FROM study_plan WHERE plan_id = ?').get(planId);
    
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: '学习计划不存在'
      });
    }
    
    const insertRecord = db.prepare(`
      INSERT INTO study_record 
      (plan_id, user_id, subject, study_date, duration_minutes, kp_id, session_id, score)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = insertRecord.run(
      planId,
      plan.user_id,
      subject,
      new Date().toISOString().split('T')[0],
      durationMinutes || 0,
      kpId,
      sessionId,
      score
    );
    
    // 更新计划的总学习时长
    const totalDuration = db.prepare(`
      SELECT SUM(duration_minutes) as total FROM study_record WHERE plan_id = ?
    `).get(planId);
    
    db.prepare(`
      UPDATE study_plan SET total_duration = ? WHERE plan_id = ?
    `).run(totalDuration.total || 0, planId);
    
    res.json({
      success: true,
      message: '学习记录添加成功',
      data: {
        recordId: result.lastInsertRowid,
        totalDuration: totalDuration.total || 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '添加学习记录失败',
      error: error.message
    });
  }
});

// 获取基于最近发展区的每日推荐学习内容
router.get('/recommendations/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取用户各学科的最近发展区知识点
    const zpdKnowledgePoints = db.prepare(`
      SELECT kp.*, aa.correct_rate, aa.ability_zone, aa.chain_break_times
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND aa.ability_zone = 'zpd'
      ORDER BY aa.correct_rate ASC
    `).all(userId);
    
    // 按学科分组
    const recommendations = {};
    zpdKnowledgePoints.forEach(kp => {
      if (!recommendations[kp.subject]) {
        recommendations[kp.subject] = [];
      }
      recommendations[kp.subject].push({
        kpId: kp.kp_id,
        kpName: kp.kp_name,
        chapter: kp.chapter,
        correctRate: kp.correct_rate,
        chainBreakTimes: kp.chain_break_times
      });
    });
    
    // 限制每个学科推荐3个知识点
    Object.keys(recommendations).forEach(subject => {
      recommendations[subject] = recommendations[subject].slice(0, 3);
    });
    
    res.json({
      success: true,
      data: {
        recommendations,
        totalZpdCount: zpdKnowledgePoints.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习推荐失败',
      error: error.message
    });
  }
});

// 获取学习计划统计
router.get('/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取总计划数
    const totalPlans = db.prepare(`
      SELECT COUNT(*) as count FROM study_plan WHERE user_id = ?
    `).get(userId);
    
    // 获取活跃计划数
    const activePlans = db.prepare(`
      SELECT COUNT(*) as count FROM study_plan WHERE user_id = ? AND status = 'active'
    `).get(userId);
    
    // 获取总学习时长
    const totalDuration = db.prepare(`
      SELECT SUM(total_duration) as total FROM study_plan WHERE user_id = ?
    `).get(userId);
    
    // 获取今日学习时长
    const today = new Date().toISOString().split('T')[0];
    const todayDuration = db.prepare(`
      SELECT SUM(duration_minutes) as total 
      FROM study_record 
      WHERE user_id = ? AND study_date = ?
    `).get(userId, today);
    
    res.json({
      success: true,
      data: {
        totalPlans: totalPlans.count || 0,
        activePlans: activePlans.count || 0,
        totalDuration: totalDuration.total || 0,
        todayDuration: todayDuration.total || 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取学习计划统计失败',
      error: error.message
    });
  }
});

module.exports = router;