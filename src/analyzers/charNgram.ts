/**
 * 字符级 N-gram 分析器
 * Character-level N-gram Analyzer
 *
 * 提取字符级 N-gram 频率分布，检测异常写作习惯
 */

import type { NgramDistribution, CharNgramFeatures } from '../types.js';

/**
 * 字符级分词器
 * 按字符拆分，忽略空格
 * @param text 输入文本
 * @returns 字符数组
 */
export function charTokenize(text: string): string[] {
  if (!text || typeof text !== 'string') {
    return [];
  }

  // 移除空格，保留所有可见字符
  return text.replace(/\s+/g, '').split('');
}

/**
 * 生成 N-gram
 * @param chars 字符数组
 * @param n N 值
 * @returns N-gram 数组
 */
export function generateNgrams(chars: string[], n: number): string[] {
  if (!chars || chars.length < n) {
    return [];
  }

  const ngrams: string[] = [];
  for (let i = 0; i <= chars.length - n; i++) {
    ngrams.push(chars.slice(i, i + n).join(''));
  }

  return ngrams;
}

/**
 * 计算 N-gram 频率分布
 * @param ngrams N-gram 数组
 * @param n N 值
 * @returns N-gram 频率分布
 */
export function calculateNgramDistribution(ngrams: string[], n: number): NgramDistribution {
  if (!ngrams || ngrams.length === 0) {
    return {
      frequencies: {},
      n
    };
  }

  // 统计每个 N-gram 的出现次数
  const counts = new Map<string, number>();
  for (const ngram of ngrams) {
    counts.set(ngram, (counts.get(ngram) || 0) + 1);
  }

  // 转换为频率（归一化）
  const total = ngrams.length;
  const frequencies: Record<string, number> = {};

  for (const [ngram, count] of counts.entries()) {
    frequencies[ngram] = count / total;
  }

  return {
    frequencies,
    n
  };
}

/**
 * 计算两个频率分布的 JS Divergence（KL 散度的对称版本）
 * @param dist1 第一个分布
 * @param dist2 第二个分布
 * @returns JS Divergence 值（0-1，越小越相似）
 */
export function calculateJSDivergence(
  dist1: Record<string, number>,
  dist2: Record<string, number>
): number {
  // 获取所有 key
  const allKeys = new Set([...Object.keys(dist1), ...Object.keys(dist2)]);

  // 构建概率向量
  const p: number[] = [];
  const q: number[] = [];

  for (const key of allKeys) {
    p.push(dist1[key] || 0);
    q.push(dist2[key] || 0);
  }

  // 计算平均分布 M = (P + Q) / 2
  const m: number[] = p.map((val, i) => (val + q[i]) / 2);

  // 计算 KL(P || M) 和 KL(Q || M)
  let klPM = 0;
  let klQM = 0;

  for (let i = 0; i < allKeys.size; i++) {
    if (m[i] > 0) {
      if (p[i] > 0) {
        klPM += p[i] * Math.log(p[i] / m[i]);
      }
      if (q[i] > 0) {
        klQM += q[i] * Math.log(q[i] / m[i]);
      }
    }
  }

  // JS Divergence = (KL(P||M) + KL(Q||M)) / 2
  return (klPM + klQM) / 2;
}

/**
 * 计算两个向量的余弦相似度
 * @param vec1 向量1
 * @param vec2 向量2
 * @returns 余弦相似度（0-1）
 */
export function cosineSimilarity(
  vec1: Record<string, number>,
  vec2: Record<string, number>
): number {
  const allKeys = new Set([...Object.keys(vec1), ...Object.keys(vec2)]);

  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;

  for (const key of allKeys) {
    const v1 = vec1[key] || 0;
    const v2 = vec2[key] || 0;
    dotProduct += v1 * v2;
    norm1 += v1 * v1;
    norm2 += v2 * v2;
  }

  if (norm1 === 0 || norm2 === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

/**
 * 计算频率分布距离（1 - 余弦相似度）
 * @param dist1 分布1
 * @param dist2 分布2
 * @returns 距离值（0-1，越小越相似）
 */
export function distributionDistance(
  dist1: Record<string, number>,
  dist2: Record<string, number>
): number {
  return 1 - cosineSimilarity(dist1, dist2);
}

/**
 * 与基准分布对比
 * @param distribution 当前分布
 * @param baseline 基准分布
 * @returns 距离分数（0-1，越高表示偏离基准越远）
 */
export function compareToBaseline(
  distribution: NgramDistribution,
  baseline: NgramDistribution
): number {
  return distributionDistance(distribution.frequencies, baseline.frequencies);
}

/**
 * 分析文本的字符级 N-gram 特征
 * @param text 输入文本
 * @param baseline 可选的基准分布
 * @returns CharNgramFeatures 字符级 N-gram 特征
 */
export function analyzeCharNgram(
  text: string,
  baseline?: { bigram?: NgramDistribution; trigram?: NgramDistribution; fourgram?: NgramDistribution }
): CharNgramFeatures {
  const chars = charTokenize(text);

  if (chars.length === 0) {
    return {
      bigramDist: { frequencies: {}, n: 2 },
      trigramDist: { frequencies: {}, n: 3 },
      fourgramDist: { frequencies: {}, n: 4 }
    };
  }

  // 生成 N-gram
  const bigrams = generateNgrams(chars, 2);
  const trigrams = generateNgrams(chars, 3);
  const fourgrams = generateNgrams(chars, 4);

  // 计算频率分布
  const bigramDist = calculateNgramDistribution(bigrams, 2);
  const trigramDist = calculateNgramDistribution(trigrams, 3);
  const fourgramDist = calculateNgramDistribution(fourgrams, 4);

  return {
    bigramDist,
    trigramDist,
    fourgramDist
  };
}

/**
 * 计算字符级特征的多样性指标
 * @param features N-gram 特征
 * @returns 字符多样性分数（0-1）
 */
export function calculateCharDiversity(features: CharNgramFeatures): number {
  const { bigramDist, trigramDist, fourgramDist } = features;

  // 计算唯一 N-gram 数量占总可能组合的比例
  // 中文字符约 3000 常用字，所以 2-gram 理论上有 3000^2 = 9M 种组合
  // 这里简化为：唯一数/总组合数的平方根比例

  const calcRatio = (dist: NgramDistribution): number => {
    const uniqueCount = Object.keys(dist.frequencies).length;
    const totalCount = Object.values(dist.frequencies).reduce((sum, f) => sum + f * 1000, 0);
    if (totalCount === 0) return 0;
    // 归一化：uniqueCount / sqrt(totalCount * 1000)，最大约 1
    return Math.min(1, uniqueCount / Math.sqrt(totalCount * 100));
  };

  const bigramRatio = calcRatio(bigramDist);
  const trigramRatio = calcRatio(trigramDist);
  const fourgramRatio = calcRatio(fourgramDist);

  // 加权平均
  return (bigramRatio * 0.2 + trigramRatio * 0.3 + fourgramRatio * 0.5);
}

export default analyzeCharNgram;
