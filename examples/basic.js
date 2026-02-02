import PersonalKnowledgeBase from "../src/index.js";

/**
 * 基础使用示例
 */
async function basicExample() {
  console.log('🚀 个人知识库 - 基础示例\n');
  
  const kb = new PersonalKnowledgeBase();
  
  // 添加示例知识
  console.log('添加示例知识...\n');
  
  await kb.addDocument('OpenClaw 是一个开源的 AI 网关平台，支持多模型接入、消息集成、浏览器控制等功能。', {
    source: 'example',
    category: 'tool',
    topic: 'OpenClaw'
  });
  
  await kb.addDocument('LangChain 是一个用于构建 LLM 应用的流行框架，提供了 Chains、Agents、Memory、Vector Stores 等核心概念。', {
    source: 'example',
    category: 'tool',
    topic: 'LangChain'
  });
  
  await kb.addDocument('吕布（?－199年），字奉先，东汉末年名将，号称"飞将"，曾效力于丁原、董卓等人。', {
    source: 'example',
    category: 'history',
    topic: '吕布'
  });
  
  await kb.addDocument('RAG（Retrieval-Augmented Generation）检索增强生成，是一种结合信息检索和生成式 AI 的技术。', {
    source: 'example',
    category: 'AI',
    topic: 'RAG'
  });
  
  // 显示统计信息
  kb.showStats();
  
  // 查询示例
  const questions = [
    '什么是 OpenClaw？',
    'LangChain 有哪些核心概念？',
    '吕布是谁？',
    '什么是 RAG？'
  ];
  
  console.log('\n📝 开始查询...\n');
  
  for (const question of questions) {
    console.log(chalk.cyan.bold(`❓ 问题: ${question}`));
    
    const result = await kb.query(question);
    
    console.log(chalk.green.bold(`💬 回答:`));
    console.log(chalk.white(result.answer));
    console.log(chalk.gray(`📂 来源: ${result.sources.join(', ')}`));
    console.log(chalk.gray('─'.repeat(50)));
    
    // 添加延迟，避免 API 限流
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  // 测试对话历史
  console.log('\n🔁 测试对话历史...\n');
  const followUp = '这些工具有什么共同点？';
  console.log(chalk.cyan.bold(`❓ 问题: ${followUp}`));
  
  const result = await kb.query(followUp);
  console.log(chalk.green.bold(`💬 回答:`));
  console.log(chalk.white(result.answer));
  console.log(chalk.gray(`📂 来源: ${result.sources.join(', ')}`));
  
  console.log('\n✅ 示例运行完成!');
}

// 导入 chalk 用于输出
import chalk from 'chalk';

basicExample().catch(error => {
  console.error('❌ 错误:', error.message);
  process.exit(1);
});
