const express = require('express');
const router = express.Router();
const { db } = require('../db/init');

// SVG几何图形路由

// 创建SVG几何图形
router.post('/', (req, res) => {
  try {
    const { sessionId, svgCode, svgDescription, geometryType } = req.body;
    
    if (!svgCode) {
      return res.status(400).json({
        success: false,
        message: 'SVG代码不能为空'
      });
    }
    
    const insertSvg = db.prepare(`
      INSERT INTO geometry_svg (session_id, svg_code, svg_description, geometry_type)
      VALUES (?, ?, ?, ?)
    `);
    
    const result = insertSvg.run(sessionId, svgCode, svgDescription, geometryType);
    
    res.json({
      success: true,
      message: 'SVG几何图形创建成功',
      data: {
        svgId: result.lastInsertRowid,
        sessionId,
        geometryType
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建SVG几何图形失败',
      error: error.message
    });
  }
});

// 获取SVG几何图形列表
router.get('/', (req, res) => {
  try {
    const { sessionId, geometryType } = req.query;
    
    let query = 'SELECT * FROM geometry_svg WHERE 1=1';
    const params = [];
    
    if (sessionId) {
      query += ' AND session_id = ?';
      params.push(sessionId);
    }
    
    if (geometryType) {
      query += ' AND geometry_type = ?';
      params.push(geometryType);
    }
    
    query += ' ORDER BY create_time DESC';
    
    const svgs = db.prepare(query).all(...params);
    
    res.json({
      success: true,
      data: svgs
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取SVG几何图形列表失败',
      error: error.message
    });
  }
});

// 获取单个SVG几何图形
router.get('/:svgId', (req, res) => {
  try {
    const { svgId } = req.params;
    
    const svg = db.prepare('SELECT * FROM geometry_svg WHERE svg_id = ?').get(svgId);
    
    if (!svg) {
      return res.status(404).json({
        success: false,
        message: 'SVG几何图形不存在'
      });
    }
    
    res.json({
      success: true,
      data: svg
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取SVG几何图形失败',
      error: error.message
    });
  }
});

// 更新SVG几何图形
router.put('/:svgId', (req, res) => {
  try {
    const { svgId } = req.params;
    const { svgCode, svgDescription, geometryType } = req.body;
    
    const updateSvg = db.prepare(`
      UPDATE geometry_svg 
      SET svg_code = COALESCE(?, svg_code),
          svg_description = COALESCE(?, svg_description),
          geometry_type = COALESCE(?, geometry_type)
      WHERE svg_id = ?
    `);
    
    const result = updateSvg.run(svgCode, svgDescription, geometryType, svgId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: 'SVG几何图形更新成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: 'SVG几何图形不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新SVG几何图形失败',
      error: error.message
    });
  }
});

// 删除SVG几何图形
router.delete('/:svgId', (req, res) => {
  try {
    const { svgId } = req.params;
    
    const result = db.prepare('DELETE FROM geometry_svg WHERE svg_id = ?').run(svgId);
    
    if (result.changes > 0) {
      res.json({
        success: true,
        message: 'SVG几何图形删除成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: 'SVG几何图形不存在'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除SVG几何图形失败',
      error: error.message
    });
  }
});

// 获取几何图形类型统计
router.get('/stats/types', (req, res) => {
  try {
    const stats = db.prepare(`
      SELECT geometry_type, COUNT(*) as count
      FROM geometry_svg
      GROUP BY geometry_type
      ORDER BY count DESC
    `).all();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取几何图形类型统计失败',
      error: error.message
    });
  }
});

module.exports = router;