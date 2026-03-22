/**
 * 修改内容相似度检测模块
 * Edit Similarity Detection Module
 *
 * 计算相邻修改版本的文本相似度，检测大量复制粘贴行为
 */

import type {
  MedicalRecordInput,
  MedicalRecordVersion,
  EditSimilarityResult
} from '../types.js';

/**
 * 相似度检测配置
 */
export interface EditSimilarityOptions {
  /** 高相似度阈值（默认 0.85），超过此值认为有复制粘贴嫌疑 */
  highSimilarityThreshold?: number;
}

/**
 * 将文本转换为词频向量
 * @param text 输入文本
 * @returns 词频映射
 */
function textToWordFrequency(text: string): Map<string, number> {
  // 简单分词：按空格和标点分割，保留中英文
  const tokens = text
    .replace(/[\s\n\r]+/g, ' ')
    .split(/[，。、！？；：""''【】（）『』（）,.!?;:"'\[\]\(\)\/\\]+/)
    .filter(token => token.length > 0);

  const freq = new Map<string, number>();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  return freq;
}

/**
 * 计算两个文本的余弦相似度（基于词频）
 * @param text1 文本1
 * @param text2 文本2
 * @returns 余弦相似度 (0-1)
 */
export function computeTextSimilarity(text1: string, text2: string): number {
  if (!text1 && !text2) return 1;
  if (!text1 || !text2) return 0;

  const freq1 = textToWordFrequency(text1);
  const freq2 = textToWordFrequency(text2);

  // 获取所有词
  const allWords = new Set<string>();
  for (const word of Array.from(freq1.keys())) allWords.add(word);
  for (const word of Array.from(freq2.keys())) allWords.add(word);

  if (allWords.size === 0) return 1;

  // 构建向量
  const vec1: number[] = [];
  const vec2: number[] = [];
  for (const word of Array.from(allWords)) {
    vec1.push(freq1.get(word) || 0);
    vec2.push(freq2.get(word) || 0);
  }

  // 计算余弦相似度
  return cosineSimilarityFromVectors(vec1, vec2);
}

/**
 * 从数值向量计算余弦相似度
 * @param vec1 向量1
 * @param vec2 向量2
 * @returns 余弦相似度 (0-1)
 */
function cosineSimilarityFromVectors(vec1: number[], vec2: number[]): number {
  if (vec1.length !== vec2.length) return 0;
  if (vec1.length === 0) return 1;

  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;

  for (let i = 0; i < vec1.length; i++) {
    dotProduct += vec1[i] * vec2[i];
    norm1 += vec1[i] * vec1[i];
    norm2 += vec2[i] * vec2[i];
  }

  const denominator = Math.sqrt(norm1) * Math.sqrt(norm2);
  if (denominator === 0) return 1; // 两个零向量认为相似

  return dotProduct / denominator;
}

/**
 * 计算相邻版本的相似度
 * @param versions 版本列表（按时间排序）
 * @returns 相邻版本对的相似度列表
 */
export function computeAdjacentVersionSimilarities(
  versions: MedicalRecordVersion[]
): number[] {
  if (versions.length < 2) return [];

  const similarities: number[] = [];
  for (let i = 0; i < versions.length - 1; i++) {
    const similarity = computeTextSimilarity(
      versions[i].content,
      versions[i + 1].content
    );
    similarities.push(similarity);
  }
  return similarities;
}

/**
 * 计算所有版本对的相似度（不含自身比较）
 * @param versions 版本列表
 * @returns 版本对相似度列表
 */
export function computeAllVersionPairSimilarities(
  versions: MedicalRecordVersion[]
): Array<{ index1: number; index2: number; similarity: number }> {
  const pairs: Array<{ index1: number; index2: number; similarity: number }> = [];

  for (let i = 0; i < versions.length; i++) {
    for (let j = i + 1; j < versions.length; j++) {
      const similarity = computeTextSimilarity(
        versions[i].content,
        versions[j].content
      );
      pairs.push({ index1: i, index2: j, similarity });
    }
  }

  return pairs;
}

/**
 * 检测高相似度版本对
 * @param similarities 相似度列表
 * @param threshold 阈值（默认 0.85）
 * @returns 高相似度版本对列表
 */
export function detectHighSimilarityPairs(
  similarities: Array<{ index1: number; index2: number; similarity: number }>,
  threshold: number = 0.85
): Array<{ versionIndex1: number; versionIndex2: number; similarity: number }> {
  return similarities
    .filter(pair => pair.similarity >= threshold)
    .map(pair => ({
      versionIndex1: pair.index1,
      versionIndex2: pair.index2,
      similarity: pair.similarity
    }));
}

/**
 * 从病历输入提取版本列表（如果存在）
 * @param record 病历输入
 * @returns 版本列表（如果不存在 versions 字段则返回空数组）
 */
export function extractVersions(record: MedicalRecordInput): MedicalRecordVersion[] {
  return record.versions || [];
}

/**
 * 分析病历的编辑相似度
 * @param record 病历输入
 * @param options 检测选项
 * @returns 编辑相似度结果
 */
export function analyzeEditSimilarity(
  record: MedicalRecordInput,
  options: EditSimilarityOptions = {}
): EditSimilarityResult {
  const {
    highSimilarityThreshold = 0.85
  } = options;

  const versions = extractVersions(record);

  // 少于2个版本无法进行相似度分析
  if (versions.length < 2) {
    return {
      versionPairs: [],
      highSimilarityPairs: [],
      maxSimilarity: 0,
      avgSimilarity: 0,
      hasCopyPaste: false
    };
  }

  // 计算所有版本对的相似度
  const allPairs = computeAllVersionPairSimilarities(versions);

  // 转换为输出格式
  const versionPairs = allPairs.map(pair => ({
    versionIndex1: pair.index1,
    versionIndex2: pair.index2,
    similarity: pair.similarity
  }));

  // 检测高相似度版本对
  const highSimilarityPairs = detectHighSimilarityPairs(allPairs, highSimilarityThreshold);

  // 计算统计值
  const similarities = allPairs.map(p => p.similarity);
  const maxSimilarity = similarities.length > 0 ? Math.max(...similarities) : 0;
  const avgSimilarity = similarities.length > 0
    ? similarities.reduce((a, b) => a + b, 0) / similarities.length
    : 0;

  // 判断是否检测到大量复制粘贴
  // 如果存在多个高相似度版本对，或最大相似度非常高，认为有复制粘贴嫌疑
  const hasCopyPaste = highSimilarityPairs.length > 1 || maxSimilarity >= 0.95;

  return {
    versionPairs,
    highSimilarityPairs,
    maxSimilarity,
    avgSimilarity,
    hasCopyPaste
  };
}

/**
 * 批量分析多个病历的编辑相似度
 * @param records 病历列表
 * @param options 检测选项
 * @returns 病历ID到编辑相似度结果的映射
 */
export function analyzeAllRecordsEditSimilarity(
  records: MedicalRecordInput[],
  options: EditSimilarityOptions = {}
): Map<string, EditSimilarityResult> {
  const results = new Map<string, EditSimilarityResult>();

  for (const record of records) {
    results.set(record.id, analyzeEditSimilarity(record, options));
  }

  return results;
}

export default {
  computeTextSimilarity,
  computeAdjacentVersionSimilarities,
  computeAllVersionPairSimilarities,
  detectHighSimilarityPairs,
  extractVersions,
  analyzeEditSimilarity,
  analyzeAllRecordsEditSimilarity
};
