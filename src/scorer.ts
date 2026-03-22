/**
 * 可信度评分引擎
 * Credibility Scoring Engine
 *
 * 整合文本风格分数、时序异常分数、语义一致性分数，生成综合可信度评级
 */

import type {
  CredibilityReport,
  CredibilityLevel,
  DetailedAnalysis,
  WarningSegment,
  VocabularyFeatures,
  SentenceFeatures,
  TemporalAnomaly,
  CrossRecordResult,
  EditSimilarityResult,
  SemanticConsistencyResult,
  MedicalRecordInput,
} from './types.js';

// ==================== 评分权重配置 ====================

/**
 * 评分权重配置
 * 各维度权重之和应为 1
 */
export interface ScoreWeights {
  /** 文本风格权重 */
  W_style: number;
  /** 时序异常权重 */
  W_temporal: number;
  /** 跨记录比对权重 */
  W_cross: number;
  /** 语义一致性权重 */
  W_semantic: number;
}

/**
 * 默认评分权重
 * W_style=0.3, W_temporal=0.3, W_cross=0.2, W_semantic=0.2
 */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  W_style: 0.3,
  W_temporal: 0.3,
  W_cross: 0.2,
  W_semantic: 0.2,
};

// ==================== 评级映射 ====================

/**
 * 评级阈值配置
 */
export interface LevelThresholds {
  /** 非常可信最低分数 */
  veryTrustedMin: number;
  /** 可信最低分数 */
  trustedMin: number;
  /** 可疑最低分数 */
  suspiciousMin: number;
}

/**
 * 默认评级阈值
 * 90-100: 非常可信, 70-89: 可信, 50-69: 可疑, <50: 高风险
 */
export const DEFAULT_THRESHOLDS: LevelThresholds = {
  veryTrustedMin: 90,
  trustedMin: 70,
  suspiciousMin: 50,
};

/**
 * 根据分数获取评级
 * @param score 综合可信度分数（0-100）
 * @param thresholds 评级阈值
 * @returns 评级
 */
export function mapScoreToLevel(
  score: number,
  thresholds: LevelThresholds = DEFAULT_THRESHOLDS
): CredibilityLevel {
  if (score >= thresholds.veryTrustedMin) {
    return '非常可信';
  }
  if (score >= thresholds.trustedMin) {
    return '可信';
  }
  if (score >= thresholds.suspiciousMin) {
    return '可疑';
  }
  return '高风险';
}

// ==================== 文本风格分数计算 ====================

/**
 * 从词汇特征计算风格分数
 * @param vocab 词汇特征
 * @returns 风格分数（0-100）
 */
function calculateVocabularyScore(vocab: VocabularyFeatures): number {
  // TTR 越低（词汇重复多）越可疑
  // 正常 TTR 约 0.4-0.6
  const ttrScore = Math.max(0, 1 - Math.abs(vocab.ttr - 0.5) * 4) * 40;

  // Hapax legomena 比例：正常约 0.4-0.6，过低可能表示复制，过高可能表示乱写
  const hapaxScore = Math.max(0, 1 - Math.abs(vocab.hapaxLegomenaRatio - 0.5) * 4) * 30;

  // 词汇丰富度
  const richnessScore = vocab.vocabularyRichness * 30;

  return Math.round(ttrScore + hapaxScore + richnessScore);
}

/**
 * 从句子特征计算风格分数
 * @param sentences 句子特征
 * @returns 风格分数（0-100）
 */
function calculateSentenceScore(sentences: SentenceFeatures): number {
  // 平均句子长度：正常约 15-35 字符
  const lengthNorm = Math.max(0, 1 - Math.abs(sentences.avgSentenceLength - 25) / 25);
  const lengthScore = lengthNorm * 30;

  // 主动句比例：正常应 > 0.7
  const activeScore = Math.min(sentences.activeSentenceRatio, 1) * 20;

  // 医疗术语密度：应有但不过高
  const medicalScore = Math.min(sentences.medicalTermDensity * 1.5, 1) * 50;

  return Math.round(lengthScore + activeScore + medicalScore);
}

/**
 * 计算文本风格综合分数
 * @param vocab 词汇特征
 * @param sentences 句子特征
 * @returns 风格分数（0-100）
 */
export function calculateStyleScore(
  vocab: VocabularyFeatures,
  sentences: SentenceFeatures
): number {
  const vocabScore = calculateVocabularyScore(vocab);
  const sentenceScore = calculateSentenceScore(sentences);

  // 词汇和句子各占 50%
  return Math.round((vocabScore + sentenceScore) / 2);
}

// ==================== 时序异常分数计算 ====================

/**
 * 计算时序异常可疑分数
 * 注意：这个分数越高表示越可疑（与可信度分数相反）
 * @param temporal 时序异常分析结果
 * @returns 时序可疑分数（0-100，越高越可疑）
 */
export function calculateTemporalSuspicionScore(temporal: TemporalAnomaly): number {
  // 集中度分数（0-1，越高越可疑）
  const concentrationPenalty = temporal.concentrationScore * 30;

  // 夜间修改比例
  const nightPenalty = temporal.nightEditRatio * 30;

  // 突击修改比例
  const rapidPenalty = temporal.intervalStats.rapidEditRatio * 25;

  // 编辑频率（次/小时），过高可疑
  const frequencyPenalty = Math.min(temporal.editsPerHour / 20, 1) * 15;

  return Math.round(Math.min(100, concentrationPenalty + nightPenalty + rapidPenalty + frequencyPenalty));
}

/**
 * 将时序可疑分数转换为可信度分数
 * @param suspicionScore 时序可疑分数（0-100）
 * @returns 时序可信度分数（0-100）
 */
export function temporalSuspicionToCredibility(suspicionScore: number): number {
  return Math.round(100 - suspicionScore);
}

// ==================== 跨记录比对分数计算 ====================

/**
 * 计算跨记录比对可信度分数
 * @param crossRecord 跨记录比对结果
 * @returns 可信度分数（0-100）
 */
export function calculateCrossRecordScore(crossRecord?: CrossRecordResult): number {
  if (!crossRecord) {
    return 100; // 无数据时默认可信
  }

  // 平均相似度越高越可信
  const similarityScore = crossRecord.avgCosineSimilarity * 60;

  // 最低相似度也有影响
  const minSimilarityBonus = crossRecord.minCosineSimilarity * 20;

  // 如果有代写嫌疑，大幅扣分
  const ghostwritingPenalty = crossRecord.hasGhostwriting ? 0 : 20;

  return Math.round(Math.min(100, similarityScore + minSimilarityBonus + ghostwritingPenalty));
}

// ==================== 语义一致性分数计算 ====================

/**
 * 计算语义一致性可信度分数
 * @param semantic 语义一致性结果
 * @returns 可信度分数（0-100）
 */
export function calculateSemanticScore(semantic?: SemanticConsistencyResult): number {
  if (!semantic) {
    return 75; // 无数据时返回默认分数
  }

  // LLM 评分本身就是可信度分数
  return Math.round(semantic.llmScore);
}

// ==================== 加权综合评分 ====================

/**
 * 评分输入参数
 */
export interface ScoringInput {
  /** 词汇特征 */
  vocabulary: VocabularyFeatures;
  /** 句子特征 */
  sentences: SentenceFeatures;
  /** 时序异常分析结果 */
  temporal: TemporalAnomaly;
  /** 跨记录比对结果（可选） */
  crossRecord?: CrossRecordResult;
  /** 编辑相似度结果（可选） */
  editSimilarity?: EditSimilarityResult;
  /** 语义一致性结果（可选） */
  semanticConsistency?: SemanticConsistencyResult;
}

/**
 * 计算综合可信度评分
 * @param input 各维度分析结果
 * @param weights 评分权重
 * @returns 综合可信度分数（0-100）
 */
export function calculateOverallScore(
  input: ScoringInput,
  weights: ScoreWeights = DEFAULT_WEIGHTS
): number {
  // 计算各维度分数
  const styleScore = calculateStyleScore(input.vocabulary, input.sentences);
  const temporalSuspicion = calculateTemporalSuspicionScore(input.temporal);
  const temporalScore = temporalSuspicionToCredibility(temporalSuspicion);
  const crossScore = calculateCrossRecordScore(input.crossRecord);
  const semanticScore = calculateSemanticScore(input.semanticConsistency);

  // 加权计算综合分数
  const totalWeight =
    weights.W_style +
    weights.W_temporal +
    weights.W_cross +
    weights.W_semantic;

  const weightedScore =
    (styleScore * weights.W_style +
      temporalScore * weights.W_temporal +
      crossScore * weights.W_cross +
      semanticScore * weights.W_semantic) /
    totalWeight;

  return Math.round(Math.max(0, Math.min(100, weightedScore)));
}

// ==================== 可疑片段标记 ====================

/**
 * 标记可疑片段
 * @param input 各维度分析结果
 * @param content 原始病历内容
 * @returns 可疑片段列表
 */
export function markWarningSegments(
  input: ScoringInput,
  content: string
): WarningSegment[] {
  const warnings: WarningSegment[] = [];

  // 1. 时序异常标记
  if (input.temporal.nightEditRatio > 0.2) {
    warnings.push({
      startIndex: 0,
      endIndex: Math.min(50, content.length),
      text: content.substring(0, Math.min(50, content.length)),
      warningType: 'time_anomaly',
      description: `夜间修改比例过高: ${(input.temporal.nightEditRatio * 100).toFixed(1)}%，夜间修改 ${input.temporal.nightEditCount} 次`,
    });
  }

  if (input.temporal.concentrationScore > 0.7) {
    warnings.push({
      startIndex: 0,
      endIndex: Math.min(50, content.length),
      text: content.substring(0, Math.min(50, content.length)),
      warningType: 'time_anomaly',
      description: `修改时间过于集中，集中度分数: ${(input.temporal.concentrationScore * 100).toFixed(1)}`,
    });
  }

  if (input.temporal.intervalStats.rapidEditRatio > 0.3) {
    warnings.push({
      startIndex: 0,
      endIndex: Math.min(50, content.length),
      text: content.substring(0, Math.min(50, content.length)),
      warningType: 'time_anomaly',
      description: `突击修改比例过高: ${(input.temporal.intervalStats.rapidEditRatio * 100).toFixed(1)}%，${input.temporal.intervalStats.rapidEdits} 次修改间隔不足 5 分钟`,
    });
  }

  // 2. 编辑相似度标记
  if (input.editSimilarity && input.editSimilarity.hasCopyPaste) {
    const highSimPairs = input.editSimilarity.highSimilarityPairs;
    if (highSimPairs.length > 0) {
      warnings.push({
        startIndex: 0,
        endIndex: Math.min(100, content.length),
        text: content.substring(0, Math.min(100, content.length)),
        warningType: 'copy_paste',
        description: `检测到 ${highSimPairs.length} 对高相似度版本（相似度 > 85%），可能存在复制粘贴行为`,
      });
    }
  }

  // 3. 跨记录比对标记
  if (input.crossRecord && input.crossRecord.hasGhostwriting) {
    warnings.push({
      startIndex: 0,
      endIndex: Math.min(50, content.length),
      text: content.substring(0, Math.min(50, content.length)),
      warningType: 'style_change',
      description: `同一医生多份病历风格差异显著，可能存在代写或跨人复制`,
    });
  }

  // 4. 语义一致性标记
  if (input.semanticConsistency && input.semanticConsistency.hasLogicalConflict) {
    const conflicts = input.semanticConsistency.inconsistencies;
    for (const conflict of conflicts) {
      // 找到相关文本在原始内容中的位置
      const textIndex = content.indexOf(conflict.relatedText);
      if (textIndex >= 0) {
        warnings.push({
          startIndex: textIndex,
          endIndex: textIndex + conflict.relatedText.length,
          text: conflict.relatedText,
          warningType: 'semantic_conflict',
          description: `[${conflict.type}] ${conflict.description}`,
        });
      } else {
        warnings.push({
          startIndex: 0,
          endIndex: Math.min(50, content.length),
          text: content.substring(0, Math.min(50, content.length)),
          warningType: 'semantic_conflict',
          description: `[${conflict.type}] ${conflict.description}`,
        });
      }
    }
  }

  return warnings;
}

// ==================== 完整报告生成 ====================

/**
 * 评分选项
 */
export interface ScoringOptions {
  /** 评分权重 */
  weights?: ScoreWeights;
  /** 评级阈值 */
  thresholds?: LevelThresholds;
}

/**
 * 生成完整可信度评分报告
 * @param record 病历输入
 * @param input 各维度分析结果
 * @param analysisTimeMs 分析耗时（毫秒）
 * @param options 评分选项
 * @returns 完整可信度评分报告
 */
export function generateCredibilityReport(
  record: MedicalRecordInput,
  input: ScoringInput,
  analysisTimeMs: number,
  options: ScoringOptions = {}
): CredibilityReport {
  const { weights = DEFAULT_WEIGHTS, thresholds = DEFAULT_THRESHOLDS } = options;

  // 计算综合分数
  const overallScore = calculateOverallScore(input, weights);

  // 获取评级
  const level = mapScoreToLevel(overallScore, thresholds);

  // 计算各维度分数
  const styleScore = calculateStyleScore(input.vocabulary, input.sentences);
  const temporalSuspicion = calculateTemporalSuspicionScore(input.temporal);
  const temporalScore = temporalSuspicionToCredibility(temporalSuspicion);
  const crossRecordScore = calculateCrossRecordScore(input.crossRecord);
  const semanticScore = calculateSemanticScore(input.semanticConsistency);

  // 标记可疑片段
  const warnings = markWarningSegments(input, record.content);

  // 构建详细分析结果
  const details: DetailedAnalysis = {
    vocabulary: input.vocabulary,
    sentences: input.sentences,
    temporal: input.temporal,
    crossRecord: input.crossRecord,
    editSimilarity: input.editSimilarity,
    semanticConsistency: input.semanticConsistency,
  };

  return {
    recordId: record.id,
    overallScore,
    level,
    styleScore,
    temporalScore,
    crossRecordScore,
    semanticScore,
    warnings,
    details,
    analyzedAt: new Date().toISOString(),
    analysisTimeMs,
  };
}

// ==================== 导出 ====================

export default {
  DEFAULT_WEIGHTS,
  DEFAULT_THRESHOLDS,
  mapScoreToLevel,
  calculateStyleScore,
  calculateTemporalSuspicionScore,
  temporalSuspicionToCredibility,
  calculateCrossRecordScore,
  calculateSemanticScore,
  calculateOverallScore,
  markWarningSegments,
  generateCredibilityReport,
};