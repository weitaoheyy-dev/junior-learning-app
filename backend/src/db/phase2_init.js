const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(__dirname, '../../data/junior_learning.db');

// Phase 2数据库扩展
function upgradeToPhase2(db) {
  // 创建评分记录表（10分制）
  db.exec(`
    CREATE TABLE IF NOT EXISTS scoring_record (
      score_id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      kp_id INTEGER,
      total_score REAL DEFAULT 0,
      process_score REAL DEFAULT 0,
      logic_score REAL DEFAULT 0,
      accuracy_score REAL DEFAULT 0,
      chain_break_type TEXT,
      break_detail TEXT,
      scoring_reason TEXT,
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES session(session_id),
      FOREIGN KEY (user_id) REFERENCES user_info(user_id),
      FOREIGN KEY (kp_id) REFERENCES knowledge_point(kp_id)
    )
  `);

  // 创建断链分析表
  db.exec(`
    CREATE TABLE IF NOT EXISTS chain_break_analysis (
      break_id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      break_type TEXT NOT NULL,
      break_description TEXT,
      related_kp_id INTEGER,
      analysis_result TEXT,
      suggestion_training TEXT,
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES session(session_id),
      FOREIGN KEY (user_id) REFERENCES user_info(user_id),
      FOREIGN KEY (related_kp_id) REFERENCES knowledge_point(kp_id)
    )
  `);

  // 创建几何模型表（6大模型）
  db.exec(`
    CREATE TABLE IF NOT EXISTS geometry_model (
      model_id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_name TEXT NOT NULL,
      model_description TEXT,
      model_characteristics TEXT,
      typical_features TEXT,
      solution_steps TEXT,
      is_builtin INTEGER DEFAULT 1,
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 创建错题本表
  db.exec(`
    CREATE TABLE IF NOT EXISTS wrong_question (
      wq_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      session_id INTEGER NOT NULL,
      kp_id INTEGER,
      question_content TEXT NOT NULL,
      student_answer TEXT,
      correct_answer TEXT,
      error_type TEXT,
      error_analysis TEXT,
      next_review_date DATE,
      review_count INTEGER DEFAULT 0,
      mastery_level TEXT DEFAULT 'unmastered',
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      update_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES user_info(user_id),
      FOREIGN KEY (session_id) REFERENCES session(session_id),
      FOREIGN KEY (kp_id) REFERENCES knowledge_point(kp_id)
    )
  `);

  // 创建SVG几何图形表
  db.exec(`
    CREATE TABLE IF NOT EXISTS geometry_svg (
      svg_id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER,
      question_id INTEGER,
      svg_code TEXT NOT NULL,
      svg_description TEXT,
      geometry_type TEXT,
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES session(session_id)
    )
  `);

  // 创建变式题表
  db.exec(`
    CREATE TABLE IF NOT EXISTS variant_question (
      vq_id INTEGER PRIMARY KEY AUTOINCREMENT,
      original_session_id INTEGER,
      user_id INTEGER NOT NULL,
      kp_id INTEGER,
      original_question TEXT NOT NULL,
      variant_question TEXT NOT NULL,
      variant_type TEXT,
      difficulty_level TEXT,
      is_used INTEGER DEFAULT 0,
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (original_session_id) REFERENCES session(session_id),
      FOREIGN KEY (user_id) REFERENCES user_info(user_id),
      FOREIGN KEY (kp_id) REFERENCES knowledge_point(kp_id)
    )
  `);

  // 创建专项训练记录表
  db.exec(`
    CREATE TABLE IF NOT EXISTS training_record (
      tr_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      training_type TEXT NOT NULL,
      kp_id INTEGER,
      session_id INTEGER,
      score REAL,
      duration_seconds INTEGER,
      completion_status TEXT DEFAULT 'in_progress',
      create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES user_info(user_id),
      FOREIGN KEY (kp_id) REFERENCES knowledge_point(kp_id),
      FOREIGN KEY (session_id) REFERENCES session(session_id)
    )
  `);

  // 插入内置几何模型数据
  const insertModel = db.prepare(`
    INSERT OR IGNORE INTO geometry_model (model_name, model_description, model_characteristics, typical_features, solution_steps)
    VALUES (?, ?, ?, ?, ?)
  `);

  const geometryModels = [
    ['平行线模型', '涉及平行线性质和判定的几何问题', 
     '同位角相等、内错角相等、同旁内角互补', 
     '两直线平行、同位角、内错角、同旁内角', 
     '1.识别平行线关系；2.应用平行线性质；3.推导其他角关系'],
    ['三角形模型', '三角形内角和、外角、全等、相似等', 
     '内角和180°、外角等于不相邻两内角之和', 
     '三角形、内角、外角、全等条件、相似比例', 
     '1.确定三角形类型；2.应用三角形性质；3.结合其他几何知识推导'],
    ['垂直与平行线', '垂线性质、平行线判定的综合应用', 
     '垂线唯一性、垂线段最短、平行线传递性', 
     '垂直、平行、垂足、平行公理', 
     '1.确定垂直/平行关系；2.应用相关性质；3.逐步推导结论'],
    ['角的关系模型', '互为补角、互为余角、对顶角、邻补角等', 
     '互为补角和为180°、互为余角和为90°、对顶角相等', 
     '补角、余角、对顶角、邻补角', 
     '1.识别角的关系类型；2.应用对应性质；3.建立等量关系'],
    ['平行四边形模型', '平行四边形性质和判定', 
     '对边平行且相等、对角相等、对角线互相平分', 
     '平行四边形、矩形、菱形、正方形', 
     '1.确定图形类型；2.应用对应性质；3.综合推导'],
    ['综合几何模型', '需要多种几何知识综合应用的复杂问题', 
     '涉及多个知识点、多种几何关系', 
     '复杂图形、多步骤推导、综合应用', 
     '1.分解问题为子问题；2.分别应用各知识点；3.整合结果得出结论']
  ];

  geometryModels.forEach(model => {
    insertModel.run(...model);
  });

  console.log('Phase 2 database upgrade completed successfully');
}

module.exports = { upgradeToPhase2 };