const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 获取特定用户和知识点的能力评估
router.get('/:userId/:kpId', (req, res) => {
  try {
    const { userId, kpId } = req.params;
    
    // 验证用户是否存在
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 验证知识点是否存在
    const kp = db.prepare('SELECT * FROM knowledge_point WHERE kp_id = ?').get(kpId);
    if (!kp) {
      return res.status(404).json({
        success: false,
        message: '知识点不存在'
      });
    }
    
    // 获取能力评估记录
    const assessment = db.prepare(`
      SELECT * FROM ability_assessment 
      WHERE user_id = ? AND kp_id = ?
    `).get(userId, kpId);
    
    // 如果不存在记录，返回默认值
    if (!assessment) {
      return res.json({
        success: true,
        data: {
          userId,
          kpId,
          correctRate: 0,
          chainBreakTimes: 0,
          avgAnswerTime: 0,
          abilityZone: 'comfort' // 默认舒适区
        }
      });
    }
    
    res.json({
      success: true,
      data: assessment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取能力评估失败',
      error: error.message
    });
  }
});

// 更新能力评估
router.put('/:userId/:kpId', (req, res) => {
  try {
    const { userId, kpId } = req.params;
    const { correctRate, chainBreakTimes, avgAnswerTime } = req.body;
    
    // 验证用户和知识点是否存在
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    const kp = db.prepare('SELECT * FROM knowledge_point WHERE kp_id = ?').get(kpId);
    if (!kp) {
      return res.status(404).json({
        success: false,
        message: '知识点不存在'
      });
    }
    
    // 验证输入数据
    if (correctRate === undefined || correctRate === null) {
      return res.status(400).json({
        success: false,
        message: '正确率不能为空'
      });
    }
    
    if (correctRate < 0 || correctRate > 100) {
      return res.status(400).json({
        success: false,
        message: '正确率必须在0-100之间'
      });
    }
    
    if (chainBreakTimes === undefined || chainBreakTimes === null) {
      return res.status(400).json({
        success: false,
        message: '断链次数不能为空'
      });
    }
    
    if (chainBreakTimes < 0) {
      return res.status(400).json({
        success: false,
        message: '断链次数不能为负数'
      });
    }
    
    // 计算能力区间
    let abilityZone;
    if (correctRate >= 85) {
      abilityZone = 'comfort';
    } else if (correctRate >= 40) {
      abilityZone = 'zpd';
    } else {
      abilityZone = 'panic';
    }
    
    // 更新或插入能力评估记录
    const upsertAssessment = db.prepare(`
      INSERT INTO ability_assessment 
      (user_id, kp_id, correct_rate, chain_break_times, avg_answer_time, ability_zone, update_time)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id, kp_id) DO UPDATE SET
        correct_rate = excluded.correct_rate,
        chain_break_times = excluded.chain_break_times,
        avg_answer_time = excluded.avg_answer_time,
        ability_zone = excluded.ability_zone,
        update_time = CURRENT_TIMESTAMP
    `);
    
    upsertAssessment.run(
      userId,
      kpId,
      correctRate,
      chainBreakTimes,
      avgAnswerTime || 0,
      abilityZone
    );
    
    res.json({
      success: true,
      message: '能力评估更新成功',
      data: {
        userId,
        kpId,
        correctRate,
        chainBreakTimes,
        avgAnswerTime: avgAnswerTime || 0,
        abilityZone
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新能力评估失败',
      error: error.message
    });
  }
});

// 获取用户的所有能力评估
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 验证用户是否存在
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    const assessments = db.prepare(`
      SELECT aa.*, kp.chapter, kp.kp_name
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ?
      ORDER BY aa.update_time DESC
    `).all(userId);
    
    res.json({
      success: true,
      data: assessments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户能力评估失败',
      error: error.message
    });
  }
});

// 获取知识点的最近发展区建议
router.get('/zpd-suggestion/:userId/:kpId', (req, res) => {
  try {
    const { userId, kpId } = req.params;
    
    // 获取能力评估
    const assessment = db.prepare(`
      SELECT * FROM ability_assessment 
      WHERE user_id = ? AND kp_id = ?
    `).get(userId, kpId);
    
    if (!assessment) {
      return res.json({
        success: true,
        data: {
          suggestion: '暂无学习数据，建议从基础题目开始练习',
          abilityZone: 'comfort',
          recommendedAction: '开始简单题目练习建立信心'
        }
      });
    }
    
    // 根据能力区间提供建议
    let suggestion, recommendedAction;
    
    switch (assessment.ability_zone) {
      case 'comfort':
        suggestion = '您在这个知识点上表现很好！可以尝试一些稍具挑战性的题目来进一步提升。';
        recommendedAction = '尝试难度稍高的题目，保持学习兴趣';
        break;
      case 'zpd':
        suggestion = '这是您的最近发展区，通过适当的引导您可以独立完成这类题目。';
        recommendedAction = '继续在当前难度下练习，这是最佳的学习区间';
        break;
      case 'panic':
        suggestion = '当前题目可能有些困难，建议先从基础概念开始练习，建立信心后再逐步提升难度。';
        recommendedAction = '回顾基础知识，从简单题目开始';
        break;
      default:
        suggestion = '数据异常，请重新开始学习';
        recommendedAction = '从基础题目开始';
    }
    
    res.json({
      success: true,
      data: {
        suggestion,
        abilityZone: assessment.ability_zone,
        correctRate: assessment.correct_rate,
        chainBreakTimes: assessment.chain_break_times,
        recommendedAction
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取ZPD建议失败',
      error: error.message
    });
  }
});

module.exports = router;