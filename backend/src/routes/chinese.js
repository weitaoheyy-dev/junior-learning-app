const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 语文学科路由

// 获取语文知识点列表
router.get('/knowledge-points', (req, res) => {
  try {
    const { chapter, grade } = req.query;
    
    let query = `
      SELECT * FROM knowledge_point 
      WHERE subject = 'chinese'
    `;
    const params = [];
    
    if (grade) {
      query += ' AND grade = ?';
      params.push(grade);
    }
    
    if (chapter) {
      query += ' AND chapter = ?';
      params.push(chapter);
    }
    
    query += ' ORDER BY kp_id ASC';
    
    const kps = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: kps
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取语文知识点失败',
      error: error.message
    });
  }
});

// 阅读理解答题公式库
router.get('/reading-formulas', (req, res) => {
  try {
    const formulas = [
      {
        id: 1,
        type: '概括主旨',
        formula: '本文通过...（事件/描写），表达了...（情感/观点），揭示了...（道理/主题）',
        example: '本文通过描写春天的景象，表达了作者对春天的喜爱之情，揭示了生命蓬勃向上的道理。'
      },
      {
        id: 2,
        type: '分析人物形象',
        formula: '从...（原文依据）可以看出，XX是一个...（性格特点）的人',
        example: '从"他默默地帮助同学"可以看出，小明是一个善良、乐于助人的人。'
      },
      {
        id: 3,
        type: '理解句子含义',
        formula: '这句话表面意思是...，深层含义是...，表达了作者...的情感',
        example: '这句话表面意思是春天来了，深层含义是新的希望和开始，表达了作者积极向上的情感。'
      },
      {
        id: 4,
        type: '分析修辞手法',
        formula: '这里运用了...（修辞手法），把...比作/拟人化为...，生动形象地写出了...的特点',
        example: '这里运用了比喻，把月亮比作玉盘，生动形象地写出了月亮圆润明亮的特点。'
      },
      {
        id: 5,
        type: '分析写作手法',
        formula: '作者采用了...（手法），通过...（具体内容），起到了...的作用',
        example: '作者采用了对比手法，通过描写城市和乡村的不同，起到了突出主题的作用。'
      },
      {
        id: 6,
        type: '分析段落作用',
        formula: '这段在内容上...，在结构上...（开头/中间/结尾的作用）',
        example: '这段在内容上描写了环境，为后文作铺垫；在结构上承上启下，过渡自然。'
      }
    ];
    
    res.json({
      success: true,
      data: formulas
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取阅读理解公式失败',
      error: error.message
    });
  }
});

// 作文高分技巧库
router.get('/writing-tips', (req, res) => {
  try {
    const tips = [
      {
        id: 1,
        category: '开头技巧',
        title: '开门见山式',
        description: '直接点明主题，简洁有力',
        example: '我的母亲是一个平凡而伟大的人。',
        applicable: '适合写人记事类作文'
      },
      {
        id: 2,
        category: '开头技巧',
        title: '环境渲染式',
        description: '通过描写环境烘托气氛',
        example: '窗外的雨淅淅沥沥地下着，我的思绪也随之飘远...',
        applicable: '适合抒情、回忆类作文'
      },
      {
        id: 3,
        category: '中间技巧',
        title: '详略得当',
        description: '重点部分详细写，次要部分简略写',
        example: '详写与母亲的一次对话，略写日常相处',
        applicable: '适合所有类型作文'
      },
      {
        id: 4,
        category: '中间技巧',
        title: '以小见大',
        description: '通过小事反映大主题',
        example: '通过一次借橡皮的小事，表现同学之间的友谊',
        applicable: '适合写人记事类作文'
      },
      {
        id: 5,
        category: '结尾技巧',
        title: '首尾呼应式',
        description: '结尾与开头照应，结构完整',
        example: '开头：母亲的爱如阳光；结尾：母爱的阳光永远照耀着我',
        applicable: '适合所有类型作文'
      },
      {
        id: 6,
        category: '结尾技巧',
        title: '升华主题式',
        description: '在结尾点明深层含义',
        example: '这件小事让我明白，真正的勇气不是不害怕，而是害怕了依然选择前行',
        applicable: '适合感悟、成长类作文'
      }
    ];
    
    // 按类别分组
    const groupedTips = {};
    tips.forEach(tip => {
      if (!groupedTips[tip.category]) {
        groupedTips[tip.category] = [];
      }
      groupedTips[tip.category].push(tip);
    });
    
    res.json({
      success: true,
      data: {
        tips,
        grouped: groupedTips,
        total: tips.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取作文技巧失败',
      error: error.message
    });
  }
});

// 获取用户的语文能力评估
router.get('/ability/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const assessments = db.prepare(`
      SELECT aa.*, kp.kp_name, kp.chapter, kp.grade
      FROM ability_assessment aa
      JOIN knowledge_point kp ON aa.kp_id = kp.kp_id
      WHERE aa.user_id = ? AND kp.subject = 'chinese'
      ORDER BY kp.chapter, kp.kp_name
    `).all(userId);
    
    // 统计各能力区间数量
    const zoneStats = {
      comfort: assessments.filter(a => a.ability_zone === 'comfort').length,
      zpd: assessments.filter(a => a.ability_zone === 'zpd').length,
      panic: assessments.filter(a => a.ability_zone === 'panic').length
    };
    
    res.json({
      success: true,
      data: {
        assessments,
        zoneStats,
        total: assessments.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取语文能力评估失败',
      error: error.message
    });
  }
});

// 获取语文错题分析
router.get('/errors/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const errors = db.prepare(`
      SELECT wq.*, kp.kp_name, kp.chapter
      FROM wrong_question wq
      JOIN knowledge_point kp ON wq.kp_id = kp.kp_id
      WHERE wq.user_id = ? AND kp.subject = 'chinese'
      ORDER BY wq.create_time DESC
    `).all(userId);
    
    // 按题型分类统计
    const errorStats = {
      reading: errors.filter(e => e.chapter === 'reading_comprehension').length,
      writing: errors.filter(e => e.chapter === 'writing').length,
      language: errors.filter(e => e.chapter === 'language_use').length,
      other: errors.filter(e => !['reading_comprehension', 'writing', 'language_use'].includes(e.chapter)).length
    };
    
    res.json({
      success: true,
      data: {
        errors,
        errorStats,
        total: errors.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取语文错题分析失败',
      error: error.message
    });
  }
});

// 阅读理解专项训练
router.get('/reading/:type', (req, res) => {
  try {
    const { type } = req.params;
    
    // 阅读理解题型
    const validTypes = ['main_idea', 'character_analysis', 'sentence_meaning', 'rhetoric', 'structure'];
    
    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: `无效的阅读理解类型。有效类型: ${validTypes.join(', ')}`
      });
    }
    
    // 获取对应类型的知识点
    const kps = db.prepare(`
      SELECT * FROM knowledge_point
      WHERE subject = 'chinese' AND chapter = 'reading_comprehension' AND kp_name LIKE ?
      ORDER BY kp_id
    `).all(`%${type}%`);
    
    res.json({
      success: true,
      data: {
        type,
        knowledgePoints: kps
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取阅读理解训练失败',
      error: error.message
    });
  }
});

module.exports = router;