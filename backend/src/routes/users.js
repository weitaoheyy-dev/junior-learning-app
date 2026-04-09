const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// 获取所有用户
router.get('/', (req, res) => {
  try {
    const users = db.prepare('SELECT * FROM user_info').all();
    res.json({
      success: true,
      data: users
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户失败',
      error: error.message
    });
  }
});

// 创建新用户
router.post('/', (req, res) => {
  try {
    const { studentName } = req.body;
    
    if (!studentName || studentName.trim() === '') {
      return res.status(400).json({
        success: false,
        message: '学生昵称不能为空'
      });
    }
    
    const insertUser = db.prepare(`
      INSERT INTO user_info (student_name)
      VALUES (?)
    `);
    
    const result = insertUser.run(studentName.trim());
    
    res.json({
      success: true,
      message: '用户创建成功',
      data: {
        userId: result.lastInsertRowid,
        studentName: studentName.trim()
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

// 获取单个用户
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
    
    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取用户失败',
      error: error.message
    });
  }
});

module.exports = router;