#!/bin/bash
# 一键启动脚本 - 初中个性化学习系统后端服务

echo "正在启动初中个性化学习系统后端服务..."

# 检查Node.js是否可用
if ! command -v node &> /dev/null
then
    echo "错误: 未找到Node.js，请先安装Node.js"
    echo "访问 https://nodejs.org/ 下载安装"
    exit 1
fi

# 检查npm是否可用
if ! command -v npm &> /dev/null
then
    echo "错误: 未找到npm，请先安装Node.js"
    exit 1
fi

# 进入backend目录
cd "$(dirname "$0")"

# 安装依赖
echo "正在安装依赖..."
npm install

# 检查配置文件
if [ ! -f "./config.json" ]; then
    echo "配置文件不存在，正在创建默认配置文件..."
    echo '{
  "apiKey": "",
  "backendUrl": "http://localhost:3000",
  "dailyLimit": 100
}' > ./config.json
    echo "请编辑config.json文件，填入您的豆包API Key"
fi

# 启动服务
echo "启动服务中..."
echo "服务将在 http://localhost:3000 运行"
echo "按 Ctrl+C 停止服务"
echo "----------------------------------------"

npm start