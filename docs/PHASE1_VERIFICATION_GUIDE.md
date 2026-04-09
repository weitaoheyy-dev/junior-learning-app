# Phase 1 功能验证指南

## 前提条件
1. Windows 10/11 系统
2. 已安装 Node.js (>=16.0)
3. Android 8.0+ 设备或模拟器（用于测试APP）
4. 火山引擎豆包API Key（需自行申请）

## 验证步骤

### 第一步：启动后端服务
1. 进入 `backend` 目录
2. 双击 `start.bat` 文件
   - 首次运行会自动安装依赖
   - 会创建默认的 `config.json` 文件
3. 等待看到输出：`Server running on port 3000`
4. 服务将在 http://localhost:3000 运行

### 第二步：配置豆包API Key
1. 在 `backend` 目录中找到 `config.json` 文件
2. 用记事本打开，填入您的豆包API Key：
   ```json
   {
     "apiKey": "您的豆包API Key",
     "backendUrl": "http://localhost:3000",
     "dailyLimit": 100
   }
   ```
3. 保存文件

### 第三步：测试后端API
1. 打开浏览器访问：http://localhost:3000/api/config/test
2. 应该看到类似：
   ```json
   {
     "success": true,
     "message": "配置测试成功（模拟）",
     "data": {
       "apiKeyValid": true,
       "backendReachable": true
     }
   }
   ```

### 第四步：准备Flutter应用
注意：由于当前环境可能没有Flutter SDK，这里提供两种验证方式

#### 方式1：如果有Flutter环境
1. 确保已安装Flutter SDK (>=3.0)
2. 进入 `flutter_app` 目录
3. 运行 `flutter pub get` 安装依赖
4. 连接Android设备或启动模拟器
5. 运行 `flutter run` 启动应用

#### 方式2：无Flutter环境的替代验证
1. 使用Postman或curl测试后端接口
2. 例如测试创建会话：
   ```bash
   curl -X POST http://localhost:3000/api/sessions \
     -H "Content-Type: application/json" \
     -d '{"userId": 1, "questionContent": "已知两直线平行，求对应角相等"}'
   ```

### 第五步：核心功能验证点
验证以下功能是否正常工作：
1. ✅ 创建用户（POST /api/users）
2. ✅ 创建会话（POST /api/sessions）
3. ✅ 会话状态流转硬锁（PUT /api/sessions/:id/step/:step）
4. ✅ 能力评估获取和更新（GET/PUT /api/ability/:userId/:kpId）
5. ✅ 交互记录存储（POST /api/interactions）
6. ✅ 豆包API封装接口（POST /api/volcano/:sessionId/next-step）
7. ✅ 教学红线双重拦截机制
8. ✅ 数据全部存储在本地SQLite数据库

### 第六步：数据验证
1. 后端服务运行时，会在 `backend/data` 目录创建 `junior_learning.db` 文件
2. 可使用SQLite浏览器工具打开验证数据是否正确写入
3. 确保没有任何数据被发送到外部服务器

## 常见问题解决

**Q: 启动时报错 "Cannot find module 'express'"**
A: 确保在backend目录下运行了 `npm install`，start.bat会自动处理此问题

**Q: 端口3000被占用**
A: 修改start.bat中的端口号，或结束占用3000端口的进程

**Q: 配置测试失败**
A: 检查config.json中是否正确填入了API Key

**Q: 应用无法连接后端**
A: 确保手机和电脑在同一WiFi网络，flutter_app中使用电脑的局域网IP（如192.168.x.x:3000）

## 下一步
完成以上验证后，请提供：
1. 哪些功能验证通过了
2. 哪些功能遇到了问题及具体错误信息
3. 是否可以进入Phase 2开发

等待您的验证结果后，我将生成正式的Phase 1验收报告。