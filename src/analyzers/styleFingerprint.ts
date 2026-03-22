/**
 * 文本风格指纹模块
 * Style Fingerprint Module
 *
 * 整合词汇级、句子级、字符级特征生成风格指纹向量
 */

import type {
  StyleFingerprint,
  VocabularyFeatures,
  SentenceFeatures,
  CharNgramFeatures
} from '../types.js';

/**
 * Min-Max 归一化
 * @param value 当前值
 * @param min 最小值
 * @param max 最大值
 * @returns 归一化后的值 (0-1)
 */
export function normalize(value: number, min: number, max: number): number {
  if (max === min) {
    return 0.5; // 避免除零
  }
  return (value - min) / (max - min);
}

/**
 * 归一化词汇特征
 * @param vocab 词汇特征
 * @returns 归一化后的特征数组 [ttr, hapaxRatio, vocabRichness]
 */
function normalizeVocabulary(vocab: VocabularyFeatures): number[] {
  // TTR 范围通常是 0.1-0.8
  const ttrNorm = normalize(vocab.ttr, 0.1, 0.8);
  // Hapax 比例通常 0.3-0.7
  const hapaxNorm = normalize(vocab.hapaxLegomenaRatio, 0.3, 0.7);
  // 词汇丰富度同 TTR
  const richnessNorm = normalize(vocab.vocabularyRichness, 0.1, 0.8);

  return [ttrNorm, hapaxNorm, richnessNorm];
}

/**
 * 归一化句子特征
 * @param sentences 句子特征
 * @returns 归一化后的特征数组
 */
function normalizeSentences(sentences: SentenceFeatures): number[] {
  // 平均句子长度：中文通常 10-50 字符
  const avgLenNorm = normalize(sentences.avgSentenceLength, 10, 50);
  // 主动句比例
  const activeNorm = sentences.activeSentenceRatio;
  // 医疗术语密度 0-1
  const medicalNorm = sentences.medicalTermDensity;

  return [avgLenNorm, activeNorm, medicalNorm];
}

/**
 * 从 N-gram 分布提取特征向量
 * @param dist N-gram 分布
 * @returns 统计特征 [entropy, uniqueRatio]
 */
function extractNgramFeatures(dist: { frequencies: Record<string, number>; n: number }): number[] {
  const freqs = Object.values(dist.frequencies);
  if (freqs.length === 0) {
    return [0, 0];
  }

  // 计算香农熵
  let entropy = 0;
  for (const f of freqs) {
    if (f > 0) {
      entropy -= f * Math.log2(f);
    }
  }

  // 唯一 N-gram 比例
  const totalPossible = Math.pow(5000, dist.n); // 假设 5000 个常用字
  const uniqueRatio = Math.min(freqs.length / totalPossible * Math.pow(5000, dist.n / 2), 1);

  return [normalize(entropy, 0, Math.log2(freqs.length || 1)), uniqueRatio];
}

/**
 * 归一化字符级 N-gram 特征
 * @param charNgram 字符级 N-gram 特征
 * @returns 归一化后的特征数组
 */
function normalizeCharNgram(charNgram: CharNgramFeatures): number[] {
  const bigramFeatures = extractNgramFeatures(charNgram.bigramDist);
  const trigramFeatures = extractNgramFeatures(charNgram.trigramDist);
  const fourgramFeatures = extractNgramFeatures(charNgram.fourgramDist);

  return [
    ...bigramFeatures,
    ...trigramFeatures,
    ...fourgramFeatures
  ];
}

/**
 * 生成风格指纹向量
 * 整合词汇级、句子级、字符级特征
 * @param vocabulary 词汇特征
 * @param sentences 句子特征
 * @param charNgram 字符级 N-gram 特征
 * @returns 归一化后的指纹向量
 */
export function generateFingerprintVector(
  vocabulary: VocabularyFeatures,
  sentences: SentenceFeatures,
  charNgram: CharNgramFeatures
): number[] {
  const vocabVector = normalizeVocabulary(vocabulary);
  const sentenceVector = normalizeSentences(sentences);
  const charNgramVector = normalizeCharNgram(charNgram);

  // 合并所有特征
  return [
    ...vocabVector,        // 3 维
    ...sentenceVector,     // 3 维
    ...charNgramVector     // 6 维 (2*3)
  ];
}

/**
 * 生成完整的风格指纹
 * @param vocabulary 词汇特征
 * @param sentences 句子特征
 * @param charNgram 字符级 N-gram 特征
 * @returns StyleFingerprint 风格指纹
 */
export function generateFingerprint(
  vocabulary: VocabularyFeatures,
  sentences: SentenceFeatures,
  charNgram: CharNgramFeatures
): StyleFingerprint {
  const vector = generateFingerprintVector(vocabulary, sentences, charNgram);

  return {
    vocabulary,
    sentences,
    charNgram,
    vector,
    generatedAt: new Date().toISOString()
  };
}

/**
 * 计算两个指纹向量的余弦相似度
 * @param vec1 向量1
 * @param vec2 向量2
 * @returns 余弦相似度 (0-1)
 */
export function cosineSimilarity(vec1: number[], vec2: number[]): number {
  if (vec1.length !== vec2.length) {
    return 0;
  }

  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;

  for (let i = 0; i < vec1.length; i++) {
    dotProduct += vec1[i] * vec2[i];
    norm1 += vec1[i] * vec1[i];
    norm2 += vec2[i] * vec2[i];
  }

  if (norm1 === 0 || norm2 === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

/**
 * 计算两个指纹的距离
 * @param fp1 指纹1
 * @param fp2 指纹2
 * @returns 距离分数 (0-1，越小越相似)
 */
export function fingerprintDistance(fp1: StyleFingerprint, fp2: StyleFingerprint): number {
  const similarity = cosineSimilarity(fp1.vector, fp2.vector);
  return 1 - similarity;
}

/**
 * 计算多个指纹的平均指纹（基准风格）
 * @param fingerprints 指纹数组
 * @returns 平均指纹向量
 */
export function computeAverageFingerprint(fingerprints: StyleFingerprint[]): number[] {
  if (fingerprints.length === 0) {
    return [];
  }

  const dimension = fingerprints[0].vector.length;
  const avgVector: number[] = new Array(dimension).fill(0);

  for (const fp of fingerprints) {
    for (let i = 0; i < dimension; i++) {
      avgVector[i] += fp.vector[i];
    }
  }

  for (let i = 0; i < dimension; i++) {
    avgVector[i] /= fingerprints.length;
  }

  return avgVector;
}

/**
 * 检测指纹是否偏离基准
 * @param fingerprint 待检测指纹
 * @param baseline 基准指纹向量
 * @param threshold 阈值（默认 0.3）
 * @returns 是否异常
 */
export function isAnomalous(
  fingerprint: StyleFingerprint,
  baseline: number[],
  threshold: number = 0.3
): boolean {
  const distance = 1 - cosineSimilarity(fingerprint.vector, baseline);
  return distance > threshold;
}

/**
 * 序列化指纹向量为字符串（用于存储/比对）
 * @param vector 指纹向量
 * @returns 序列化字符串
 */
export function serializeVector(vector: number[]): string {
  return vector.map(v => v.toFixed(4)).join(',');
}

/**
 * 反序列化字符串为指纹向量
 * @param serialized 序列化字符串
 * @returns 指纹向量
 */
export function deserializeVector(serialized: string): number[] {
  return serialized.split(',').map(v => parseFloat(v));
}

export default {
  normalize,
  generateFingerprintVector,
  generateFingerprint,
  cosineSimilarity,
  fingerprintDistance,
  computeAverageFingerprint,
  isAnomalous,
  serializeVector,
  deserializeVector
};