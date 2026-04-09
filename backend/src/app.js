const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB } = require('./db/init');
const userRoutes = require('./routes/users');
const configRoutes = require('./routes/config');
const sessionRoutes = require('./routes/sessions');
const abilityRoutes = require('./routes/ability');
const interactionRoutes = require('./routes/interactions');
const volcanoRoutes = require('./routes/volcano');
const modelsRoutes = require('./routes/models');
const scoringRoutes = require('./routes/scoring');
const wrongQuestionRoutes = require('./routes/wrong_questions');
const geometryModelRoutes = require('./routes/geometry_models');
const variantRoutes = require('./routes/variants');
const geometrySvgRoutes = require('./routes/geometry_svg');
const trainingRoutes = require('./routes/training');
const englishRoutes = require('./routes/english');
const chineseRoutes = require('./routes/chinese');
const historyRoutes = require('./routes/history');
const politicsRoutes = require('./routes/politics');
const interestRoutes = require('./routes/interest');
const learningProfileRoutes = require('./routes/learning_profile');
const parentDashboardRoutes = require('./routes/parent_dashboard');
const homeworkRoutes = require('./routes/homework');
const studyPlanRoutes = require('./routes/study_plan');
const reviewRoutes = require('./routes/review');
const multiUserRoutes = require('./routes/multi_user');
const apiOptimizationRoutes = require('./routes/api_optimization');
const offlineRoutes = require('./routes/offline');
const zpdFlowRoutes = require('./routes/zpd_flow');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// 路由
app.use('/api/users', userRoutes);
app.use('/api/config', configRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/ability', abilityRoutes);
app.use('/api/interactions', interactionRoutes);
app.use('/api/volcano', volcanoRoutes);
app.use('/api/models', modelsRoutes);
app.use('/api/scoring', scoringRoutes);
app.use('/api/wrong-questions', wrongQuestionRoutes);
app.use('/api/geometry-models', geometryModelRoutes);
app.use('/api/variants', variantRoutes);
app.use('/api/geometry-svg', geometrySvgRoutes);
app.use('/api/training', trainingRoutes);
app.use('/api/english', englishRoutes);
app.use('/api/chinese', chineseRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/politics', politicsRoutes);
app.use('/api/interest', interestRoutes);
app.use('/api/learning-profile', learningProfileRoutes);
app.use('/api/parent', parentDashboardRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/study-plan', studyPlanRoutes);
app.use('/api/review', reviewRoutes);
app.use('/api/multi-user', multiUserRoutes);
app.use('/api/api-optimization', apiOptimizationRoutes);
app.use('/api/offline', offlineRoutes);
app.use('/api/zpd-flow', zpdFlowRoutes);

// 根路径 - 显示API信息
app.get('/', (req, res) => {
  res.json({
    name: '初中个性化学习系统 API',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      users: '/api/users',
      config: '/api/config',
      sessions: '/api/sessions',
      ability: '/api/ability',
      interactions: '/api/interactions',
      volcano: '/api/volcano',
      models: '/api/models',
      scoring: '/api/scoring',
      wrongQuestions: '/api/wrong-questions',
      geometryModels: '/api/geometry-models',
      variants: '/api/variants',
      geometrySvg: '/api/geometry-svg',
      training: '/api/training',
      english: '/api/english',
      chinese: '/api/chinese',
      history: '/api/history',
      politics: '/api/politics',
      interest: '/api/interest',
      learningProfile: '/api/learning-profile',
      parent: '/api/parent',
      homework: '/api/homework',
      studyPlan: '/api/study-plan',
      review: '/api/review',
      multiUser: '/api/multi-user',
      apiOptimization: '/api/api-optimization',
      offline: '/api/offline',
      zpdFlow: '/api/zpd-flow'
    },
    docs: 'https://github.com/junior-learning/docs'
  });
});

// 错误处理中间件
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 404处理
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const startServer = async () => {
  try {
    // 初始化数据库
    await initDB();
    
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`API endpoints available at http://localhost:${PORT}/api`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;