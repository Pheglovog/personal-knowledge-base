import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { MemoryVectorStore } from "langchain/vectorstores/memory";
import { Document } from "@langchain/core/documents";
import fs from "fs/promises";
import path from "path";
import "dotenv/config";
import chalk from "chalk";
import ora from "ora";
import { v4 as uuidv4 } from "uuid";

/**
 * 个人知识库类
 * 基于 LangChain 的 RAG（检索增强生成）系统
 */
class PersonalKnowledgeBase {
  constructor(config = {}) {
    if (!process.env.OPENAI_API_KEY && !config.apiKey) {
      throw new Error("缺少 OPENAI_API_KEY，请在 .env 中配置或通过参数传入 apiKey。");
    }

    // 配置模型
    this.model = new ChatOpenAI({
      modelName: config.model || process.env.DEFAULT_MODEL || "gpt-4o-mini",
      temperature: config.temperature || 0.7,
      maxTokens: config.maxTokens || 1000,
      apiKey: config.apiKey || process.env.OPENAI_API_KEY
    });
    
    // 配置嵌入模型
    this.embeddings = new OpenAIEmbeddings({
      apiKey: config.apiKey || process.env.OPENAI_API_KEY
    });
    this.vectorStore = new MemoryVectorStore(this.embeddings);
    this.knowledgeDir = config.knowledgeDir || path.join(process.cwd(), "data/knowledge");
    
    // 对话历史
    this.conversationHistory = [];
    this.maxHistoryLength = config.maxHistoryLength || 10;

    // 文档分块配置
    this.chunkSize = config.chunkSize || 500;
    this.chunkOverlap = config.chunkOverlap || 50;
    
    // 知识库统计
    this.stats = {
      totalDocs: 0,
      totalChunks: 0,
      lastLoaded: null
    };
  }

  /**
   * 加载知识文件到向量存储
   * @returns {Promise<Object>} 加载的文档统计信息
   */
  async loadKnowledge(options = {}) {
    const spinner = ora(chalk.cyan("正在加载知识文件...")).start();
    
    try {
      if (options.reset) {
        this.vectorStore = new MemoryVectorStore(this.embeddings);
        this.stats = { totalDocs: 0, totalChunks: 0, lastLoaded: null };
      }

      const documents = [];
      const knowledgePath = this.knowledgeDir;
      
      // 检查知识目录是否存在
      try {
        await fs.access(knowledgePath);
      } catch {
        spinner.warn(chalk.yellow(`知识目录不存在: ${knowledgePath}`));
        return { loaded: 0, errors: 0 };
      }
      
      const files = await fs.readdir(knowledgePath);
      const supportedFiles = files.filter(file => {
        const ext = path.extname(file).toLowerCase();
        return ext === ".md" || ext === ".txt" || ext === ".json";
      });
      
      for (const file of supportedFiles) {
        const filePath = path.join(knowledgePath, file);
        try {
          const content = await fs.readFile(filePath, "utf-8");
          const chunks = this.splitContent(content, this.chunkSize, this.chunkOverlap);
          chunks.forEach((chunk, index) => {
            documents.push(new Document({
              pageContent: chunk,
              metadata: {
                source: file,
                chunkId: uuidv4(),
                chunkIndex: index
              }
            }));
          });
          
          spinner.succeed(chalk.green(`✓ ${file}`));
          spinner.start();
        } catch (error) {
          spinner.fail(chalk.red(`✗ ${file}: ${error.message}`));
          spinner.start();
        }
      }
      
      if (documents.length > 0) {
        await this.vectorStore.addDocuments(documents);
      }
      
      // 更新统计
      this.stats.totalDocs = supportedFiles.length;
      this.stats.totalChunks = documents.length;
      this.stats.lastLoaded = new Date().toISOString();
      
      spinner.succeed(
        chalk.green.bold(`✓ 加载完成! ${documents.length} 个文档块, ${this.stats.totalDocs} 个文件`)
      );
      
      return { 
        loaded: documents.length, 
        files: this.stats.totalDocs,
        errors: 0
      };
      
    } catch (error) {
      spinner.fail(chalk.red(`加载失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 分割内容为小块
   * @param {string} content - 原始内容
   * @param {number} chunkSize - 每块大小
   * @param {number} overlap - 每块重叠大小
   * @returns {Array<string>} 分割后的内容块
   */
  splitContent(content, chunkSize = 500, overlap = 50) {
    const chunks = [];
    const paragraphs = content.split(/\n\n+/);
    let currentChunk = "";

    const pushChunk = (chunk) => {
      const trimmed = chunk.trim();
      if (trimmed) chunks.push(trimmed);
    };

    for (const paragraph of paragraphs) {
      if (paragraph.length > chunkSize) {
        pushChunk(currentChunk);
        currentChunk = "";

        for (let i = 0; i < paragraph.length; i += (chunkSize - overlap)) {
          const part = paragraph.slice(i, i + chunkSize);
          pushChunk(part);
        }
        continue;
      }

      if (currentChunk.length + paragraph.length > chunkSize && currentChunk) {
        pushChunk(currentChunk);
        currentChunk = "";
      }
      currentChunk += paragraph + "\n\n";
    }

    pushChunk(currentChunk);
    return chunks;
  }

  /**
   * 查询知识库
   * @param {string} question - 用户问题
   * @param {number} k - 返回的相关文档数量
   * @returns {Promise<Object>} 查询结果
   */
  async query(question, k = 3) {
    const spinner = ora(chalk.cyan("正在搜索知识库...")).start();
    
    try {
      if (this.stats.totalChunks === 0) {
        spinner.fail(chalk.yellow("知识库为空，请先加载知识文件"));
        return {
          answer: "知识库为空，请先加载知识文件。",
          sources: [],
          context: []
        };
      }

      // 检索相关文档
      const results = await this.vectorStore.similaritySearch(question, k);
      
      spinner.succeed(chalk.green(`找到 ${results.length} 个相关片段`));
      
      if (results.length === 0) {
        return {
          answer: "抱歉，我在知识库中没有找到相关信息。",
          sources: [],
          context: []
        };
      }
      
      // 构建上下文
      const context = results.map(doc => 
        `【来源: ${doc.metadata.source}】\n${doc.pageContent}`
      ).join('\n\n---\n\n');
      
      // 添加对话历史到提示词
      const historyContext = this.conversationHistory
        .slice(-4) // 只保留最近4轮对话
        .map(msg => `${msg.role === 'user' ? '用户' : '助手'}: ${msg.content}`)
        .join('\n');
      
      const systemPrompt = `你是一个基于个人知识库的AI助手。
根据提供的上下文信息回答问题。如果上下文中没有相关信息，请明确说明。
保持回答简洁、准确、有帮助。

对话历史：
${historyContext || '（暂无历史记录）'}

注意：参考历史对话中的信息，但以当前提供的上下文为主要依据。`;

      const userPrompt = `【知识库上下文】
${context}

【当前问题】
${question}`;

      const thinkingSpinner = ora(chalk.cyan("正在思考回答...")).start();
      
      // 调用模型生成回答
      const response = await this.model.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage(userPrompt)
      ]);
      
      thinkingSpinner.succeed(chalk.green("回答生成完成"));
      
      // 保存到对话历史
      this.conversationHistory.push({ role: 'user', content: question });
      this.conversationHistory.push({ role: 'assistant', content: response.content });
      
      // 限制历史长度
      if (this.conversationHistory.length > this.maxHistoryLength * 2) {
        this.conversationHistory = this.conversationHistory.slice(-this.maxHistoryLength * 2);
      }
      
      return {
        answer: response.content,
        sources: [...new Set(results.map(r => r.metadata.source))],
        context: results.map(r => r.pageContent)
      };
      
    } catch (error) {
      spinner.fail(chalk.red(`查询失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 添加新文档到知识库
   * @param {string} text - 文档内容
   * @param {Object} metadata - 元数据
   */
  async addDocument(text, metadata = {}) {
    const spinner = ora(chalk.cyan("正在添加文档...")).start();
    
    try {
      const chunks = this.splitContent(text, this.chunkSize, this.chunkOverlap);
      const documents = chunks.map((chunk, index) => new Document({
        pageContent: chunk,
        metadata: {
          ...metadata,
          chunkId: uuidv4(),
          chunkIndex: index
        }
      }));
      
      await this.vectorStore.addDocuments(documents);
      
      this.stats.totalChunks += documents.length;
      if (!this.stats.lastLoaded) {
        this.stats.lastLoaded = new Date().toISOString();
      }
      
      spinner.succeed(chalk.green(`✓ 已添加 ${documents.length} 个文档块`));
      
    } catch (error) {
      spinner.fail(chalk.red(`添加失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 显示知识库统计信息
   */
  showStats() {
    console.log(chalk.bold.cyan('\n📊 知识库统计'));
    console.log(chalk.gray('─'.repeat(30)));
    console.log(`📁 文档数量: ${chalk.yellow(this.stats.totalDocs)}`);
    console.log(`📝 文档块数: ${chalk.yellow(this.stats.totalChunks)}`);
    console.log(`💬 对话轮数: ${chalk.yellow(Math.floor(this.conversationHistory.length / 2))}`);
    console.log(`🕐 最后更新: ${chalk.yellow(this.stats.lastLoaded || '未加载')}`);
    console.log(chalk.gray('─'.repeat(30)));
  }

  /**
   * 清空对话历史
   */
  clearHistory() {
    this.conversationHistory = [];
    console.log(chalk.green.bold('✓ 对话历史已清空'));
  }
}

/**
 * 交互式 CLI 界面
 */
async function interactiveMode() {
  console.log(chalk.cyan.bold('\n📚 个人知识库 v2.0\n'));
  
  const kb = new PersonalKnowledgeBase();
  await kb.loadKnowledge({ reset: true });
  
  kb.showStats();
  
  const readline = await import('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const ask = (question) => new Promise(resolve => rl.question(question, resolve));

  console.log(chalk.gray('\n💡 提示: 输入 help 查看命令, exit 退出\n'));
  
  while (true) {
    const input = await ask(chalk.blue('❓ 问题> '));
    
    if (!input.trim()) continue;

    const cmd = input.trim().toLowerCase();
    
    // 命令处理
    if (cmd === 'exit' || cmd === 'quit' || cmd === 'q') {
      break;
    }
    
    if (cmd === 'help' || cmd === 'h') {
      console.log(chalk.bold.cyan('\n📖 命令列表:'));
      console.log('  help, h    - 显示帮助');
      console.log('  stats, s   - 显示统计信息');
      console.log('  clear, c   - 清空对话历史');
      console.log('  reload, r  - 重新加载知识库');
      console.log('  exit, q    - 退出\n');
      continue;
    }
    
    if (cmd === 'stats' || cmd === 's') {
      kb.showStats();
      continue;
    }
    
    if (cmd === 'clear' || cmd === 'c') {
      kb.clearHistory();
      continue;
    }
    
    if (cmd === 'reload' || cmd === 'r') {
      await kb.loadKnowledge({ reset: true });
      continue;
    }
    
    // 处理问题
    console.log();
    const result = await kb.query(input);
    
    console.log(chalk.bold.green('\n💬 回答:'));
    console.log(chalk.white(result.answer));
    
    if (result.sources.length > 0) {
      console.log(chalk.gray('\n📂 来源: ') + chalk.cyan(result.sources.join(', ')));
    }
    
    console.log(chalk.gray('─'.repeat(50)));
  }

  rl.close();
  console.log(chalk.green.bold('\n👋 再见!\n'));
}

// 主程序入口
async function main() {
  try {
    await interactiveMode();
  } catch (error) {
    console.error(chalk.red.bold('\n❌ 发生错误:'), error.message);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}

export default PersonalKnowledgeBase;
