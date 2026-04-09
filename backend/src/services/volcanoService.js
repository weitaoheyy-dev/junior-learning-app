const axios = require('axios');
const fs = require('fs');
const path = require('path');

// 豆包API配置
const VOLC_CONFIG_PATH = path.resolve(__dirname, '../../volc_config.json');
const DEFAULT_VOLC_CONFIG = {
  apiKey: '',
  apiUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  activeModel: 'pro', // 默认使用Pro模型
  models: {
    pro: {
      name: '豆包2.0 Pro',
      modelId: 'ep-20240506173629-tqhfz',
      description: '更强大的推理能力，适合复杂题目和深度分析'
    },
    lite: {
      name: '豆包2.0 Lite',
      modelId: 'ep-20240506173629-xxxxx', // 需要用户填入实际的Lite模型ID
      description: '响应更快，适合简单题目和日常练习'
    }
  }
};

// 加载火山引擎配置
function loadVolcConfig() {
  try {
    if (fs.existsSync(VOLC_CONFIG_PATH)) {
      const data = fs.readFileSync(VOLC_CONFIG_PATH, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading volc config:', error);
  }
  return DEFAULT_VOLC_CONFIG;
}

// 保存火山引擎配置
function saveVolcConfig(config) {
  try {
    fs.writeFileSync(VOLC_CONFIG_PATH, JSON.stringify(config, null, 2));
    return true;
  } catch (error) {
    console.error('Error saving volc config:', error);
    return false;
  }
}

// 获取当前激活的模型配置
function getActiveModelConfig() {
  const config = loadVolcConfig();
  const activeModel = config.activeModel || 'pro';
  return config.models[activeModel] || config.models.pro;
}

// 创建axios实例
function createAxiosInstance() {
  const config = loadVolcConfig();
  return axios.create({
    baseURL: config.apiUrl,
    headers: {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    },
    timeout: 30000 // 30秒超时
  });
}

// 切换模型
function switchModel(modelType) {
  const config = loadVolcConfig();
  if (!config.models[modelType]) {
    return {
      success: false,
      message: `无效的模型类型: ${modelType}`,
      availableModels: Object.keys(config.models)
    };
  }
  
  config.activeModel = modelType;
  if (saveVolcConfig(config)) {
    return {
      success: true,
      message: `已切换到 ${config.models[modelType].name}`,
      activeModel: modelType,
      modelConfig: config.models[modelType]
    };
  } else {
    return {
      success: false,
      message: '保存配置失败'
    };
  }
}

// 获取所有可用模型
function getAvailableModels() {
  const config = loadVolcConfig();
  const models = [];
  for (const [key, value] of Object.entries(config.models)) {
    models.push({
      id: key,
      name: value.name,
      modelId: value.modelId,
      description: value.description,
      isActive: config.activeModel === key
    });
  }
  return {
    success: true,
    data: models,
    activeModel: config.activeModel
  };
}

// 教学红线检测函数
function checkTeachingRedLines(responseText, context = {}) {
  const redLineViolations = [];
  
  // 1. 检查是否给出完整解题步骤或最终答案
  const answerPatterns = [
    /因此.*?等于.*?\d+/g,
    /所以.*?是.*?\d+/g,
    /答案.*?是.*?\d+/g,
    /步骤\d+[:：]/g,
    /第一步.*?第二步/g,
    /最终答案[:：]/g
  ];
  
  for (const pattern of answerPatterns) {
    if (pattern.test(responseText)) {
      redLineViolations.push('给出完整解题步骤或最终答案');
      break;
    }
  }
  
  // 2. 检查是否一次问多个问题
  const questionMarkCount = (responseText.match(/\?/g) || []).length;
  if (questionMarkCount > 1) {
    redLineViolations.push('一次问多个问题');
  }
  
  // 3. 检查是否无脑夸奖
  const praisePatterns = [
    /太棒了/g,
    /你真聪明/g,
    /进步巨大/g,
    /非常好/g,
    /优秀/g,
    /惊艳/g
  ];
  
  for (const pattern of praisePatterns) {
    if (pattern.test(responseText)) {
      redLineViolations.push('使用无脑夸奖语言');
      break;
    }
  }
  
  // 4. 检查回复长度（根据上下文）
  const maxLength = context.maxLength || 100; // 默认100字符
  if (responseText.length > maxLength) {
    redLineViolations.push(`回复超过${maxLength}字符限制`);
  }
  
  return redLineViolations;
}

// 根据会话环节获取对应的prompt模板
function getPromptTemplate(step, context = {}) {
  const { questionContent, abilityZone, studentInput, kpName, status } = context;
  
  switch (step) {
    case 'pre_check': // 前置检查环节
      return `你是一个严格的初中数学老师，学生刚提交了一道题目。
当前题目：${questionContent}
请你用一句话引导学生先写出自己的解题尝试，或者标注出卡在哪一步。
绝对不能给任何提示或解题思路，只能要求学生先尝试。
回复不超过50字。`;
    
    case 'reverse_deduction': // 逆向倒推环节
      return `你是一个严格的初中数学几何老师，必须100%遵守以下规则：
1. 绝对不给答案、不剧透解题思路
2. 只能问一个开放式问题
3. 回复简洁不超过80字

当前题目：${questionContent}
学生当前能力区间：${abilityZone}
请你引导学生进行逆向倒推，从结论出发，逐步倒推到已知条件。
生成一个引导性问题。`;
    
    case 'forward_deduction': // 正向推导环节
      return `你是一个严格的初中数学几何老师，必须100%遵守以下规则，绝对不能突破：
1. 绝对不给完整解题步骤、最终答案、完整解题思路
2. 只能问一个开放式问题，绝对不能一次问多个问题
3. 绝对不无脑夸奖，只能说「正确，继续」或者指出具体的逻辑/定理依据错误
4. 必须引导学生自己说出结论和对应的定理依据，不能替学生思考
5. 回复必须简洁，不超过100字

当前题目：${questionContent}
学生当前能力区间：${abilityZone}
学生上一步的回答：${studentInput}
学生已经完成逆向倒推，明确了从已知到结论的路径。
请你基于以上内容，生成一个单问题，引导学生完成下一步推导。`;
    
    case 'chain_break_guidance': // 断链引导环节
      return `你是一个严格的初中数学老师，必须遵守以下规则：
1. 绝对不给答案、不剧透解题思路
2. 只能问一个开放式问题，引导学生发现自己的逻辑漏洞
3. 回复不超过80字，语言简洁

当前题目：${questionContent}
学生当前断链的步骤：${studentInput}
请你生成一个引导问题，帮学生找到断链的原因，自主修正。`;
    
    case 'model_summary': // 模型归纳环节
      return `你是一个严格的初中数学几何老师，必须100%遵守以下规则：
1. 绝对不给答案
2. 只能问一个开放式问题
3. 回复简洁不超过100字

当前题目：${questionContent}
学生当前能力区间：${abilityZone}
学生已完成推导，请你引导学生归纳总结这道题的几何模型和解题套路。
生成一个引导性问题。`;
    
    case 'flow_adjustment': // 心流调整环节
      return `你是一个初中数学引导老师，必须遵守以下规则：
1. 学生连续正确，就小幅提升挑战难度，问一个延伸的开放式问题
2. 学生连续错误，就把问题拆解为更简单的小问题，落在最近发展区内
3. 绝对不给答案，只能问一个开放式问题，回复不超过80字

当前知识点：${kpName}
学生当前能力区间：${abilityZone}
学生连续交互状态：${status}
请你生成符合要求的引导问题。`;
    
    default:
      return `你是一个严格的初中数学老师，必须遵守教学原则：
1. 不给答案，只能问引导性问题
2. 只能问一个开放式问题
3. 回复简洁不超过100字

当前题目：${questionContent}
请你继续引导学生思考这个问题。`;
  }
}

// 调用豆包API并应用双重红线拦截
async function callVolcanoApiWithRedLines(prompt, context = {}) {
  const axiosInstance = createAxiosInstance();
  const volcConfig = loadVolcConfig();
  const activeModelConfig = getActiveModelConfig();
  
  // 前置拦截：检查prompt是否符合基本要求
  if (!prompt || prompt.trim() === '') {
    return {
      success: false,
      response: '请先完成当前步骤的学习，然后再继续。',
      usedFallback: true
    };
  }
  
  let lastError = null;
  
  // 最多重试3次
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await axiosInstance.post('/chat/completions', {
        model: activeModelConfig.modelId, // 使用当前激活的模型ID
        messages: [
          { role: 'system', content: '你是一个严格遵守教学原则的初中数学老师。' },
          { role: 'user', content: prompt }
        ],
        max_tokens: 200,
        temperature: 0.7
      });
      
      const aiResponse = response.data.choices[0].message.content.trim();
      
      // 后置拦截：检查AI返回内容是否违反教学红线
      const violations = checkTeachingRedLines(aiResponse, {
        ...context,
        maxLength: 100
      });
      
      if (violations.length === 0) {
        // 没有违规，返回正常结果
        return {
          success: true,
          response: aiResponse,
          usedFallback: false,
          attemptCount: attempt + 1,
          modelUsed: activeModelConfig.name // 记录使用的模型
        };
      } else {
        // 有违规，记录错误并准备重试
        lastError = {
          violations,
          response: aiResponse
        };
        
        // 如果是最后一次尝试，使用后备响应
        if (attempt === 2) {
          return {
            success: false,
            response: generateFallbackResponse(context.step, context),
            usedFallback: true,
            violations: lastError.violations,
            modelUsed: activeModelConfig.name
          };
        }
        
        // 否则继续重试
        continue;
      }
    } catch (error) {
      lastError = error;
      
      // 网络错误或其他异常，如果是最后一次尝试则使用后备响应
      if (attempt === 2) {
        return {
          success: false,
          response: generateFallbackResponse(context.step, context),
          usedFallback: true,
          error: error.message,
          modelUsed: activeModelConfig.name
        };
      }
      
      // 否则继续重试
      continue;
    }
  }
  
  // 理论上不会到达这里
  return {
    success: false,
    response: generateFallbackResponse(context.step, context),
    usedFallback: true,
    error: lastError?.message || '未知错误',
    modelUsed: activeModelConfig.name
  };
}

// 生成后备响应（当API调用失败或内容不合规时使用）
function generateFallbackResponse(step, context = {}) {
  const { questionContent } = context;
  
  switch (step) {
    case 'pre_check':
      return '请你先写出自己的解题尝试，或者标注出你卡在哪一步。';
      
    case 'reverse_deduction':
      return '请你从结论出发，想想最后一步需要什么条件？';
      
    case 'forward_deduction':
      return '请你思考一下，接下来应该用什么定理或者性质来推导？';
      
    case 'chain_break_guidance':
      return '你能说明一下这一步的依据是什么吗？';
      
    case 'model_summary':
      return '这道题用到了我们学过的哪个几何模型？';
      
    case 'flow_adjustment':
      return '我们来想想这个问题的关键在哪里？';
      
    default:
      return '请你继续思考这个问题。';
  }
}

// 主服务函数
async function generateAiResponse(sessionId, step, context = {}) {
  try {
    // 获取会话信息以丰富上下文
    const { db } = require('../db/init');
    const session = db.prepare(`
      SELECT s.*, kp.kp_name, kp.chapter
      FROM session s
      LEFT JOIN knowledge_point kp ON s.kp_id = kp.kp_id
      WHERE s.session_id = ?
    `).get(sessionId);
    
    if (!session) {
      throw new Error('会话不存在');
    }
    
    // 增强上下文
    const enhancedContext = {
      ...context,
      questionContent: session.question_content,
      kpName: session.kp_name || '相交线与平行线',
      chapter: session.chapter || 'intersecting_and_parallel_lines',
      step
    };
    
    // 获取对应的prompt模板
    const prompt = getPromptTemplate(step, enhancedContext);
    
    // 调用API并应用双重红线拦截
    const result = await callVolcanoApiWithRedLines(prompt, enhancedContext);
    
    // 记录token消耗（简化版）
    const tokenConsume = result.response ? Math.ceil(result.response.length / 2) : 0;
    
    return {
      ...result,
      tokenConsume,
      sessionId,
      step,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    console.error('Error in generateAiResponse:', error);
    return {
      success: false,
      response: '系统暂时无法响应，请稍后重试。',
      usedFallback: true,
      tokenConsume: 0,
      error: error.message
    };
  }
}

module.exports = {
  generateAiResponse,
  loadVolcConfig,
  saveVolcConfig,
  checkTeachingRedLines,
  getPromptTemplate,
  getActiveModelConfig,
  switchModel,
  getAvailableModels
};