const express = require('express');
const router = express.Router();
const { db } = require('../db/init');
const crypto = require('crypto');

// 多用户管理路由

// 创建新用户（孩子账号）
router.post('/', (req, res) => {
  try {
    const { studentName, parentPassword } = req.body;
    
    if (!studentName || !parentPassword) {
      return res.status(400).json({
        success: false,
        message: '学生昵称和家长密码不能为空'
      });
    }
    
    // 验证家长密码
    const config = db.prepare(`
      SELECT config_value FROM system_config WHERE config_key = 'parent_password_hash'
    `).get();
    
    const passwordHash = crypto.createHash('sha256').update(parentPassword).digest('hex');
    const storedHash = config ? config.config_value : crypto.createHash('sha256').update('parent123').digest('hex');
    
    if (passwordHash !== storedHash) {
      return res.status(403).json({
        success: false,
        message: '家长密码错误'
      });
    }
    
    // 检查用户名是否已存在
    const existingUser = db.prepare('SELECT * FROM user_info WHERE student_name = ?').get(studentName);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: '该昵称已被使用'
      });
    }
    
    // 创建新用户
    const insertUser = db.prepare('INSERT INTO user_info (student_name) VALUES (?)');
    const result = insertUser.run(studentName);
    
    res.json({
      success: true,
      message: '用户创建成功',
      data: {
        userId: result.lastInsertRowid,
        studentName
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建用户失败',
      error: error.message
    });
  }
});

// 获取所有用户列表
router.get('/', (req, res) => {
  try {
    const users = db.prepare(`
      SELECT 
        u.user_id,
        u.student_name,
        u.create_time,
        u.update_time,
        COUNT(DISTINCT s.session_id) as total_sessions,
        COUNT(DISTINCT ir.record_id) as total_interactions
      FROM user_info u
      LEFT JOIN session s ON u.user_id = s.user_id
      LEFT JOIN interaction_record ir ON u.user_id = ir.user_id
      GROUP BY u.user_id
      ORDER BY u.create_time DESC
    `).all();
    
    res.json({
      success: true,
      data: users
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户列表失败',
      error: error.message
    });
  }
});

// 获取单个用户详情
router.get('/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 获取用户学习统计
    const stats = {
      totalSessions: db.prepare('SELECT COUNT(*) as count FROM session WHERE user_id = ?').get(userId).count,
      totalInteractions: db.prepare('SELECT COUNT(*) as count FROM interaction_record WHERE user_id = ?').get(userId).count,
      totalCorrect: db.prepare('SELECT SUM(is_correct) as count FROM interaction_record WHERE user_id = ?').get(userId).count || 0,
      totalWrongQuestions: db.prepare('SELECT COUNT(*) as count FROM wrong_question WHERE user_id = ?').get(userId).count,
      totalStudyPlans: db.prepare('SELECT COUNT(*) as count FROM study_plan WHERE user_id = ?').get(userId).count
    };
    
    res.json({
      success: true,
      data: {
        user,
        stats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户详情失败',
      error: error.message
    });
  }
});

// 更新用户信息
router.put('/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { studentName, parentPassword } = req.body;
    
    if (!studentName) {
      return res.status(400).json({
        success: false,
        message: '学生昵称不能为空'
      });
    }
    
    // 验证家长密码（如果提供）
    if (parentPassword) {
      const config = db.prepare(`
        SELECT config_value FROM system_config WHERE config_key = 'parent_password_hash'
      `).get();
      
      const passwordHash = crypto.createHash('sha256').update(parentPassword).digest('hex');
      const storedHash = config ? config.config_value : crypto.createHash('sha256').update('parent123').digest('hex');
      
      if (passwordHash !== storedHash) {
        return res.status(403).json({
          success: false,
          message: '家长密码错误'
        });
      }
    }
    
    // 检查用户名是否已被其他用户使用
    const existingUser = db.prepare('SELECT * FROM user_info WHERE student_name = ? AND user_id != ?').get(studentName, userId);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: '该昵称已被其他用户使用'
      });
    }
    
    // 更新用户
    const updateUser = db.prepare('UPDATE user_info SET student_name = ?, update_time = CURRENT_TIMESTAMP WHERE user_id = ?');
    const result = updateUser.run(studentName, userId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: '用户信息更新成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新用户信息失败',
      error: error.message
    });
  }
});

// 删除用户（需要家长密码验证）
router.delete('/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const { parentPassword } = req.body;
    
    if (!parentPassword) {
      return res.status(400).json({
        success: false,
        message: '请输入家长密码'
      });
    }
    
    // 验证家长密码
    const config = db.prepare(`
      SELECT config_value FROM system_config WHERE config_key = 'parent_password_hash'
    `).get();
    
    const passwordHash = crypto.createHash('sha256').update(parentPassword).digest('hex');
    const storedHash = config ? config.config_value : crypto.createHash('sha256').update('parent123').digest('hex');
    
    if (passwordHash !== storedHash) {
      return res.status(403).json({
        success: false,
        message: '家长密码错误'
      });
    }
    
    // 删除用户相关数据（级联删除）
    const deleteOperations = [
      'DELETE FROM interaction_record WHERE user_id = ?',
      'DELETE FROM scoring_record WHERE user_id = ?',
      'DELETE FROM chain_break_analysis WHERE user_id = ?',
      'DELETE FROM wrong_question WHERE user_id = ?',
      'DELETE FROM variant_question WHERE user_id = ?',
      'DELETE FROM training_record WHERE user_id = ?',
      'DELETE FROM study_record WHERE user_id = ?',
      'DELETE FROM homework_correction WHERE user_id = ?',
      'DELETE FROM study_plan WHERE user_id = ?',
      'DELETE FROM ability_assessment WHERE user_id = ?',
      'DELETE FROM session WHERE user_id = ?',
      'DELETE FROM user_info WHERE user_id = ?'
    ];
    
    db.transaction(() => {
      deleteOperations.forEach(sql => {
        db.prepare(sql).run(userId);
      });
    })();
    
    res.json({
      success: true,
      message: '用户及其所有数据已删除'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除用户失败',
      error: error.message
    });
  }
});

// 导出用户数据
router.get('/:userId/export', (req, res) => {
  try {
    const { userId } = req.params;
    
    // 获取用户信息
    const user = db.prepare('SELECT * FROM user_info WHERE user_id = ?').get(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 获取所有相关数据
    const exportData = {
      user,
      sessions: db.prepare('SELECT * FROM session WHERE user_id = ?').all(userId),
      interactions: db.prepare('SELECT * FROM interaction_record WHERE user_id = ?').all(userId),
      abilityAssessments: db.prepare('SELECT * FROM ability_assessment WHERE user_id = ?').all(userId),
      wrongQuestions: db.prepare('SELECT * FROM wrong_question WHERE user_id = ?').all(userId),
      scoringRecords: db.prepare('SELECT * FROM scoring_record WHERE user_id = ?').all(userId),
      studyPlans: db.prepare('SELECT * FROM study_plan WHERE user_id = ?').all(userId),
      exportedAt: new Date().toISOString()
    };
    
    res.json({
      success: true,
      data: exportData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '导出用户数据失败',
      error: error.message
    });
  }
});

module.exports = router;