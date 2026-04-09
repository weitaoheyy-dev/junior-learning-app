const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 间隔重复复习提醒路由

// 艾宾浩斯复习间隔（天数）
const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60];

// 获取今日复习提醒
router.get('/today/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const today = new Date().toISOString().split('T')[0];
    
    // 获取今日需要复习的错题
    const reviewItems = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.chapter, kp.subject
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? 
        AND wq.next_review_date <= ? 
        AND wq.mastery_level != 'mastered'
      ORDER BY wq.next_review_date ASC, wq.review_count ASC
    `).all(userId, today);
    
    // 按学科分组
    const groupedBySubject = {};
    reviewItems.forEach(item => {
      const subject = item.subject || '其他';
      if (!groupedBySubject[subject]) {
        groupedBySubject[subject] = [];
      }
      groupedBySubject[subject].push(item);
    });
    
    // 计算复习统计
    const stats = {
      total: reviewItems.length,
      bySubject: {},
      byMasteryLevel: {
        unmastered: reviewItems.filter(i => i.mastery_level === 'unmastered').length,
        mastering: reviewItems.filter(i => i.mastery_level === 'mastering').length
      }
    };
    
    Object.keys(groupedBySubject).forEach(subject => {
      stats.bySubject[subject] = groupedBySubject[subject].length;
    });
    
    res.json({
      success: true,
      data: {
        reviewItems,
        groupedBySubject,
        stats,
        date: today
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取今日复习提醒失败',
      error: error.message
    });
  }
});

// 获取未来7天的复习计划
router.get('/week/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const today = new Date();
    const weekEnd = new Date(today);
    weekEnd.setDate(today.getDate() + 7);
    
    // 获取未来7天需要复习的内容
    const reviewSchedule = db.prepare(`
      SELECT 
        next_review_date as review_date,
        COUNT(*) as item_count,
        GROUP_CONCAT(DISTINCT kp.subject) as subjects
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? 
        AND wq.next_review_date >= ? 
        AND wq.next_review_date <= ?
        AND wq.mastery_level != 'mastered'
      GROUP BY next_review_date
      ORDER BY next_review_date ASC
    `).all(
      userId, 
      today.toISOString().split('T')[0], 
      weekEnd.toISOString().split('T')[0]
    );
    
    // 获取已掌握的知识点数量
    const masteredCount = db.prepare(`
      SELECT COUNT(*) as count 
      FROM wrong_question 
      WHERE user_id = ? AND mastery_level = 'mastered'
    `).get(userId);
    
    res.json({
      success: true,
      data: {
        reviewSchedule,
        masteredCount: masteredCount.count || 0,
        period: {
          start: today.toISOString().split('T')[0],
          end: weekEnd.toISOString().split('T')[0]
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取周复习计划失败',
      error: error.message
    });
  }
});

// 完成复习并更新状态
router.post('/complete/:wqId', (req, res) => {
  try {
    const { wqId } = req.params;
    const { isCorrect, timeSpent } = req.body;
    
    // 获取当前复习记录
    const item = db.prepare('SELECT * FROM wrong_question WHERE wq_id = ?').get(wqId);
    
    if (!item) {
      return res.status(404).json({
        success: false,
        message: '复习记录不存在'
      });
    }
    
    // 更新复习次数和下次复习日期
    const newReviewCount = item.review_count + 1;
    const intervalIndex = Math.min(newReviewCount - 1, REVIEW_INTERVALS.length - 1);
    const nextReviewDate = new Date();
    nextReviewDate.setDate(nextReviewDate.getDate() + REVIEW_INTERVALS[intervalIndex]);
    
    // 确定掌握状态
    let masteryLevel = item.mastery_level;
    if (isCorrect && newReviewCount >= 3) {
      masteryLevel = 'mastered';
    } else if (isCorrect) {
      masteryLevel = 'mastering';
    } else {
      masteryLevel = 'unmastered';
    }
    
    // 更新记录
    const updateItem = db.prepare(`
      UPDATE wrong_question 
      SET review_count = ?, 
          mastery_level = ?, 
          next_review_date = ?,
          update_time = CURRENT_TIMESTAMP
      WHERE wq_id = ?
    `);
    
    updateItem.run(
      newReviewCount,
      masteryLevel,
      nextReviewDate.toISOString().split('T')[0],
      wqId
    );
    
    // 记录复习历史
    const insertHistory = db.prepare(`
      INSERT INTO review_history (wq_id, user_id, review_date, is_correct, time_spent, review_count)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    insertHistory.run(
      wqId,
      item.user_id,
      new Date().toISOString(),
      isCorrect ? 1 : 0,
      timeSpent || 0,
      newReviewCount
    );
    
    res.json({
      success: true,
      message: '复习完成',
      data: {
        wqId,
        reviewCount: newReviewCount,
        masteryLevel,
        nextReviewDate: nextReviewDate.toISOString().split('T')[0],
        intervalDays: REVIEW_INTERVALS[intervalIndex]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新复习状态失败',
      error: error.message
    });
  }
});

// 获取复习统计
router.get('/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取各掌握状态的数量
    const masteryStats = db.prepare(`
      SELECT 
        mastery_level,
        COUNT(*) as count
      FROM wrong_question
      WHERE user_id = ?
      GROUP BY mastery_level
    `).all(userId);
    
    // 获取复习历史统计
    const reviewHistoryStats = db.prepare(`
      SELECT 
        COUNT(*) as total_reviews,
        SUM(is_correct) as correct_reviews,
        AVG(time_spent) as avg_time_spent
      FROM review_history
      WHERE user_id = ?
    `).get(userId);
    
    // 获取各学科的复习统计
    const subjectStats = db.prepare(`
      SELECT 
        kp.subject,
        COUNT(*) as total,
        SUM(CASE WHEN wq.mastery_level = 'mastered' THEN 1 ELSE 0 END) as mastered,
        SUM(CASE WHEN wq.mastery_level = 'mastering' THEN 1 ELSE 0 END) as mastering,
        SUM(CASE WHEN wq.mastery_level = 'unmastered' THEN 1 ELSE 0 END) as unmastered
      FROM wrong_question wq
      LEFT JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ?
      GROUP BY kp.subject
    `).all(userId);
    
    // 格式化掌握状态统计
    const formattedMasteryStats = {
      unmastered: 0,
      mastering: 0,
      mastered: 0
    };
    masteryStats.forEach(stat => {
      formattedMasteryStats[stat.mastery_level] = stat.count;
    });
    
    res.json({
      success: true,
      data: {
        masteryStats: formattedMasteryStats,
        reviewHistory: {
          totalReviews: reviewHistoryStats.total_reviews || 0,
          correctReviews: reviewHistoryStats.correct_reviews || 0,
          accuracy: reviewHistoryStats.total_reviews > 0 
            ? ((reviewHistoryStats.correct_reviews / reviewHistoryStats.total_reviews) * 100).toFixed(2)
            : 0,
          avgTimeSpent: reviewHistoryStats.avg_time_spent || 0
        },
        subjectStats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取复习统计失败',
      error: error.message
    });
  }
});

// 获取复习间隔配置
router.get('/intervals', (req, res) => {
  res.json({
    success: true,
    data: {
      intervals: REVIEW_INTERVALS,
      description: '艾宾浩斯遗忘曲线复习间隔（天数）'
    }
  });
});

module.exports = router;