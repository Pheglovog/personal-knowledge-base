# 个人知识库

基于 LangChain 的个人知识库系统。

## 功能特性

- 📚 文档自动加载（支持 md, txt）
- 🔍 智能检索与回答
- 💾 内存向量存储
- 🤖 基于 GPT 的问答系统

## 快速开始

### 1. 安装依赖

```bash
cd ~/AIGC
npm install
```

### 2. 配置环境变量

复制示例配置文件并填入你的 API Key：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入你的 OpenAI API Key。

### 3. 添加知识文件

将你的文档（md 或 txt 格式）放入 `data/knowledge/` 目录。

### 4. 运行

```bash
# 启动交互式知识库
npm start

# 或运行基础示例
npm test
```

## 项目结构

```
.
├── src/
│   └── index.js          # 主程序
├── examples/
│   └── basic.js          # 基础示例
├── data/
│   └── knowledge/        # 知识文件目录
├── package.json
└── README.md
```

## 使用方式

### 交互模式

```bash
npm start
```

输入问题，系统会基于知识库内容回答。

### 编程方式

```javascript
import PersonalKnowledgeBase from "./src/index.js";

const kb = new PersonalKnowledgeBase();
await kb.loadKnowledge();
const result = await kb.query("你的问题");
console.log(result.answer);
```

## 配置选项

可以在初始化时传入配置：

```javascript
const kb = new PersonalKnowledgeBase({
  model: "gpt-4o-mini",
  temperature: 0.7,
  maxTokens: 1000,
  chunkSize: 500,
  chunkOverlap: 50,
  maxHistoryLength: 10,
  knowledgeDir: "./data/knowledge"
});
```

## 技术栈

- LangChain
- OpenAI (GPT)
- Node.js
