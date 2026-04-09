const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 10分制评分标准
const SCORING_STANDARDS = {
  process: {
    max: 4,
    criteria: {
      4: '过程完整，每一步都有明确的推理依据',
      3: '过程基本完整，大部分步骤有依据',
      2: '过程有缺漏，部分步骤缺失依据',
      1: '过程严重不完整，多数步骤无依据',
      0: '无有效过程'
    }
  },
  logic: {
    max: 3,
    criteria: {
      3: '逻辑严密，推理链条完整无断链',
      2: '逻辑基本正确，有1-2处小断链',
      1: '逻辑有明显错误，有3处以上断链',
      0: '逻辑混乱，无法理解'
    }
  },
  accuracy: {
    max: 3,
    criteria: {
      3: '答案完全正确',
      2: '答案部分正确',
      1: '答案错误但思路有可取之处',
      0: '答案完全错误'
    }
  }
};

// 断链类型定义
const CHAIN_BREAK_TYPES = {
  REVIEW: '审题断链',
  ENTRY: '入口断链',
  REASONING: '推理断链',
  CONNECTION: '连接断链',
  STANDARD: '规范断链'
};

// 分析学生的答题过程并打分
function analyzeAndScore(sessionData, interactionRecords) {
  let processScore = 0;
  let logicScore = 0;
  let accuracyScore = 0;
  let breakType = null;
  let breakDetail = [];
  let reason = '';

  // 分析交互记录
  const totalSteps = interactionRecords.length;
  let correctSteps = 0;
  let chainBreaks = 0;
  let hasLogicalSteps = false;

  interactionRecords.forEach(record => {
    if (record.is_correct) correctSteps++;
    if (record.chain_break) {
      chainBreaks++;
      breakDetail.push(`步骤${record.record_id}: ${record.student_input}`);
    }
    if (record.student_input && record.student_input.length > 10) hasLogicalSteps = true;
  });

  // 计算过程分（满分4分）
  if (totalSteps >= 5) {
    processScore = 4;
  } else if (totalSteps >= 3) {
    processScore = 3;
  } else if (totalSteps >= 1) {
    processScore = 2;
  } else {
    processScore = 1;
  }

  // 计算逻辑分（满分3分）
  if (chainBreaks === 0 && hasLogicalSteps) {
    logicScore = 3;
  } else if (chainBreaks <= 1) {
    logicScore = 2;
  } else if (chainBreaks <= 3) {
    logicScore = 1;
  } else {
    logicScore = 0;
  }

  // 计算准确率分（满分3分）
  const accuracyRate = totalSteps > 0 ? correctSteps / totalSteps : 0;
  if (accuracyRate >= 0.9) {
    accuracyScore = 3;
  } else if (accuracyRate >= 0.6) {
    accuracyScore = 2;
  } else if (accuracyRate >= 0.3) {
    accuracyScore = 1;
  } else {
    accuracyScore = 0;
  }

  // 分析断链类型
  if (chainBreaks > 0) {
    if (breakDetail.some(d => d.includes('审题') || d.includes('理解题目'))) {
      breakType = CHAIN_BREAK_TYPES.REVIEW;
    } else if (breakDetail.some(d => d.includes('第一步') || d.includes('入口'))) {
      breakType = CHAIN_BREAK_TYPES.ENTRY;
    } else if (breakDetail.some(d => d.includes('推理') || d.includes('推导'))) {
      breakType = CHAIN_BREAK_TYPES.REASONING;
    } else if (breakDetail.some(d => d.includes('连接') || d.includes('过渡'))) {
      breakType = CHAIN_BREAK_TYPES.CONNECTION;
    } else {
      breakType = CHAIN_BREAK_TYPES.STANDARD;
    }
  }

  // 生成评分原因
  reason = `过程分${processScore}/4: ${SCORING_STANDARDS.process.criteria[processScore]}; `;
  reason += `逻辑分${logicScore}/3: ${SCORING_STANDARDS.logic.criteria[logicScore]}; `;
  reason += `准确分${accuracyScore}/3: ${SCORING_STANDARDS.accuracy.criteria[accuracyScore]}`;

  return {
    totalScore: processScore + logicScore + accuracyScore,
    processScore,
    logicScore,
    accuracyScore,
    breakType,
    breakDetail: breakDetail.join('\n'),
    reason
  };
}

// 对会话进行评分
router.post('/score/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    
    // 获取会话信息
    const session = db.prepare(`
      SELECT s.*, kp.kp_id, kp.kp_name
      FROM session s
      LEFT JOIN knowledge_point kp ON s.kp_id = kp.kp_id
      WHERE s.session_id = ?
    `).get(sessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        message: '会话不存在'
      });
    }
    
    // 获取交互记录
    const interactions = db.prepare(`
      SELECT * FROM interaction_record
      WHERE session_id = ?
      ORDER BY create_time ASC
    `).all(sessionId);
    
    // 分析并打分
    const scoringResult = analyzeAndScore(session, interactions);
    
    // 保存评分记录
    const insertScoring = db.prepare(`
      INSERT INTO scoring_record 
      (session_id, user_id, kp_id, total_score, process_score, logic_score, accuracy_score, 
       chain_break_type, break_detail, scoring_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = insertScoring.run(
      sessionId,
      session.user_id,
      session.kp_id,
      scoringResult.totalScore,
      scoringResult.processScore,
      scoringResult.logicScore,
      scoringResult.accuracyScore,
      scoringResult.breakType,
      scoringResult.breakDetail,
      scoringResult.reason
    );
    
    // 如果有断链，记录到断链分析表
    if (scoringResult.breakType) {
      const insertBreak = db.prepare(`
        INSERT INTO chain_break_analysis
        (session_id, user_id, break_type, break_description, related_kp_id)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      insertBreak.run(
        sessionId,
        session.user_id,
        scoringResult.breakType,
        scoringResult.breakDetail,
        session.kp_id
      );
    }
    
    res.json({
      success: true,
      message: '评分完成',
      data: {
        scoreId: result.lastInsertRowid,
        ...scoringResult,
        sessionId,
        kpName: session.kp_name
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '评分失败',
      error: error.message
    });
  }
});

// 获取用户的评分历史
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const scores = db.prepare(`
      SELECT sr.*, kp.kp_name, s.question_content
      FROM scoring_record sr
      LEFT JOIN knowledge_point kp ON sr.kp_id = kp.kp_id
      LEFT JOIN session s ON sr.session_id = s.session_id
      WHERE sr.user_id = ?
      ORDER BY sr.create_time DESC
    `).all(userId);
    
    res.json({
      success: true,
      data: scores
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取评分历史失败',
      error: error.message
    });
  }
});

// 获取评分标准
router.get('/standards', (req, res) => {
  res.json({
    success: true,
    data: SCORING_STANDARDS
  });
});

// 获取断链类型
router.get('/break-types', (req, res) => {
  res.json({
    success: true,
    data: CHAIN_BREAK_TYPES
  });
});

// 获取用户的断链分析
router.get('/breaks/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const breaks = db.prepare(`
      SELECT cba.*, kp.kp_name, s.question_content
      FROM chain_break_analysis cba
      LEFT JOIN knowledge_point kp ON cba.related_kp_id = kp.kp_id
      LEFT JOIN session s ON cba.session_id = s.session_id
      WHERE cba.user_id = ?
      ORDER BY cba.create_time DESC
    `).all(userId);
    
    // 统计断链类型分布
    const typeStats = {};
    breaks.forEach(b => {
      typeStats[b.break_type] = (typeStats[b.break_type] || 0) + 1;
    });
    
    res.json({
      success: true,
      data: {
        breaks,
        typeStats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取断链分析失败',
      error: error.message
    });
  }
});

module.exports = router;