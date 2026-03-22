/**
 * 词汇级特征分析器
 * Vocabulary-level Feature Analyzer
 *
 * 计算 Type-Token Ratio、词汇丰富度、hapax legomena 比例等词汇特征
 */

import type { VocabularyFeatures } from '../types.js';

/**
 * 简单中英文分词
 * 支持空格、标点和常见分隔符分割
 * @param text 输入文本
 * @returns 词汇数组
 */
export function tokenize(text: string): string[] {
  if (!text || typeof text !== 'string') {
    return [];
  }

  // 移除非文本字符，保留中文、英文、数字
  // 使用正则将文本分割成词汇
  const tokens: string[] = [];

  // 匹配中文字符或英文单词或数字序列
  const regex = /[\u4e00-\u9fff]+|[a-zA-Z]+|\d+/g;
  const matches = text.match(regex);

  if (matches) {
    for (const match of matches) {
      const normalized = match.toLowerCase().trim();
      if (normalized.length > 0) {
        tokens.push(normalized);
      }
    }
  }

  return tokens;
}

/**
 * 计算 Type-Token Ratio (TTR)
 * TTR = 不同词数 / 总词数
 * @param tokens 词汇数组
 * @returns TTR 值 (0-1)
 */
export function calculateTTR(tokens: string[]): number {
  if (!tokens || tokens.length === 0) {
    return 0;
  }

  const uniqueTokens = new Set(tokens);
  return uniqueTokens.size / tokens.length;
}

/**
 * 计算 Hapax Legomena 比例
 * Hapax Legomena = 只出现一次的词 / 总词数
 * @param tokens 词汇数组
 * @returns hapax legomena 比例 (0-1)
 */
export function calculateHapaxRatio(tokens: string[]): number {
  if (!tokens || tokens.length === 0) {
    return 0;
  }

  // 统计每个词的出现次数
  const wordCount = new Map<string, number>();
  for (const token of tokens) {
    wordCount.set(token, (wordCount.get(token) || 0) + 1);
  }

  // 统计只出现一次的词的数量
  let hapaxCount = 0;
  for (const count of wordCount.values()) {
    if (count === 1) {
      hapaxCount++;
    }
  }

  return hapaxCount / tokens.length;
}

/**
 * 分析文本的词汇特征
 * @param text 输入文本
 * @returns VocabularyFeatures 词汇分析特征
 */
export function analyzeVocabulary(text: string): VocabularyFeatures {
  const tokens = tokenize(text);
  const totalTokens = tokens.length;

  if (totalTokens === 0) {
    return {
      ttr: 0,
      vocabularyRichness: 0,
      hapaxLegomenaRatio: 0,
      totalTokens: 0,
      uniqueTokens: 0,
      hapaxCount: 0
    };
  }

  const uniqueTokensSet = new Set(tokens);
  const uniqueTokens = uniqueTokensSet.size;

  // 统计 hapax legomena
  const wordCount = new Map<string, number>();
  for (const token of tokens) {
    wordCount.set(token, (wordCount.get(token) || 0) + 1);
  }

  let hapaxCount = 0;
  for (const count of wordCount.values()) {
    if (count === 1) {
      hapaxCount++;
    }
  }

  const ttr = uniqueTokens / totalTokens;
  const vocabularyRichness = ttr; // 词汇丰富度等同于 TTR
  const hapaxLegomenaRatio = hapaxCount / totalTokens;

  return {
    ttr,
    vocabularyRichness,
    hapaxLegomenaRatio,
    totalTokens,
    uniqueTokens,
    hapaxCount
  };
}

export default analyzeVocabulary;
