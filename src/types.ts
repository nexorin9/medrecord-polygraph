/**
 * 病历测谎仪 - 核心数据类型定义
 * Medical Record Polygraph Detector - Core Type Definitions
 */

// ==================== 输入结构 ====================

/**
 * 病历输入数据
 */
export interface MedicalRecordInput {
  /** 病历唯一标识 */
  id: string;
  /** 患者ID */
  patientId: string;
  /** 医生ID */
  doctorId: string;
  /** 病历文本内容 */
  content: string;
  /** 病历修改时间戳数组（ISO 8601格式） */
  timestamps: string[];
  /** 病历版本历史（可选） */
  versions?: MedicalRecordVersion[];
}

/**
 * 病历版本历史
 */
export interface MedicalRecordVersion {
  /** 版本时间戳 */
  timestamp: string;
  /** 版本内容 */
  content: string;
}

// ==================== 词汇级特征 ====================

/**
 * 词汇分析特征
 */
export interface VocabularyFeatures {
  /** Type-Token Ratio（类型-标记比） */
  ttr: number;
  /** 词汇丰富度（不同词数/总词数） */
  vocabularyRichness: number;
  /** Hapax Legomena 比例（只出现一次的词/总词数） */
  hapaxLegomenaRatio: number;
  /** 总词数 */
  totalTokens: number;
  /** 不同词数 */
  uniqueTokens: number;
  /** hapax legomena 数量 */
  hapaxCount: number;
}

// ==================== 句子级特征 ====================

/**
 * 句子分析特征
 */
export interface SentenceFeatures {
  /** 平均句子长度（字符数） */
  avgSentenceLength: number;
  /** 句子总数 */
  totalSentences: number;
  /** 主动句比例 */
  activeSentenceRatio: number;
  /** 被动句比例 */
  passiveSentenceRatio: number;
  /** 医疗术语密度（医疗词数/总词数） */
  medicalTermDensity: number;
  /** 医疗术语数量 */
  medicalTermCount: number;
}

// ==================== 字符级 N-gram 特征 ====================

/**
 * N-gram 频率分布
 */
export interface NgramDistribution {
  /** N-gram 到频率的映射 */
  frequencies: Record<string, number>;
  /** N 值（2, 3, 或 4） */
  n: number;
}

/**
 * 字符级 N-gram 特征
 */
export interface CharNgramFeatures {
  /** 2-gram 分布 */
  bigramDist: NgramDistribution;
  /** 3-gram 分布 */
  trigramDist: NgramDistribution;
  /** 4-gram 分布 */
  fourgramDist: NgramDistribution;
}

// ==================== 文本风格指纹 ====================

/**
 * 文本风格指纹向量
 * 整合词汇级、句子级、字符级特征
 */
export interface StyleFingerprint {
  /** 词汇特征 */
  vocabulary: VocabularyFeatures;
  /** 句子特征 */
  sentences: SentenceFeatures;
  /** 字符级 N-gram 特征 */
  charNgram: CharNgramFeatures;
  /** 指纹向量（归一化后的特征数组） */
  vector: number[];
  /** 生成指纹的时间戳 */
  generatedAt: string;
}

// ==================== 时序异常 ====================

/**
 * 时间间隔统计
 */
export interface IntervalStats {
  /** 平均修改间隔（分钟） */
  meanIntervalMinutes: number;
  /** 修改间隔标准差（分钟） */
  stdDevMinutes: number;
  /** 最小间隔（分钟） */
  minIntervalMinutes: number;
  /** 最大间隔（分钟） */
  maxIntervalMinutes: number;
  /** 突击修改次数（间隔<5分钟） */
  rapidEdits: number;
  /** 突击修改比例 */
  rapidEditRatio: number;
}

/**
 * 时序异常分析结果
 */
export interface TemporalAnomaly {
  /** 集中度分数（0-1，越高越可疑：时间过于集中） */
  concentrationScore: number;
  /** 夜间修改比例（22:00-06:00） */
  nightEditRatio: number;
  /** 夜间修改次数 */
  nightEditCount: number;
  /** 间隔统计 */
  intervalStats: IntervalStats;
  /** 时间跨度（分钟） */
  timeSpanMinutes: number;
  /** 编辑频率（次/小时） */
  editsPerHour: number;
}

// ==================== 跨记录比对 ====================

/**
 * 跨记录比对结果
 */
export interface CrossRecordResult {
  /** 平均余弦相似度 */
  avgCosineSimilarity: number;
  /** 最低相似度 */
  minCosineSimilarity: number;
  /** 异常偏离的记录对 */
  anomalousPairs: Array<{
    recordId1: string;
    recordId2: string;
    similarity: number;
  }>;
  /** 是否检测到代写/复制嫌疑 */
  hasGhostwriting: boolean;
}

// ==================== 编辑相似度 ====================

/**
 * 编辑相似度结果
 */
export interface EditSimilarityResult {
  /** 版本对相似度列表 */
  versionPairs: Array<{
    versionIndex1: number;
    versionIndex2: number;
    similarity: number;
  }>;
  /** 高相似度版本对（相似度>阈值） */
  highSimilarityPairs: Array<{
    versionIndex1: number;
    versionIndex2: number;
    similarity: number;
  }>;
  /** 最大相似度 */
  maxSimilarity: number;
  /** 平均相似度 */
  avgSimilarity: number;
  /** 是否检测到大量复制粘贴 */
  hasCopyPaste: boolean;
}

// ==================== 语义一致性 ====================

/**
 * 语义不一致项
 */
export interface SemanticInconsistency {
  /** 不一致类型 */
  type: 'diagnosis_conflict' | 'timeline_conflict' | 'symptom_contradiction' | 'medication_conflict';
  /** 描述 */
  description: string;
  /** 相关文本片段 */
  relatedText: string;
  /** 严重程度（0-1） */
  severity: number;
}

/**
 * LLM 语义一致性检测结果
 */
export interface SemanticConsistencyResult {
  /** LLM 评分（0-100，可信度分数） */
  llmScore: number;
  /** 检测到的不一致项 */
  inconsistencies: SemanticInconsistency[];
  /** 是否有逻辑矛盾 */
  hasLogicalConflict: boolean;
  /** 错误信息（如有） */
  error?: string;
}

// ==================== 可信度评分报告 ====================

/**
 * 详细分析结果
 */
export interface DetailedAnalysis {
  /** 词汇分析 */
  vocabulary: VocabularyFeatures;
  /** 句子分析 */
  sentences: SentenceFeatures;
  /** 时序分析 */
  temporal: TemporalAnomaly;
  /** 跨记录比对（可选） */
  crossRecord?: CrossRecordResult;
  /** 编辑相似度 */
  editSimilarity?: EditSimilarityResult;
  /** 语义一致性（可选） */
  semanticConsistency?: SemanticConsistencyResult;
}

/**
 * 可疑片段标记
 */
export interface WarningSegment {
  /** 开始位置（字符索引） */
  startIndex: number;
  /** 结束位置（字符索引） */
  endIndex: number;
  /** 可疑文本 */
  text: string;
  /** 警告类型 */
  warningType: 'copy_paste' | 'time_anomaly' | 'style_change' | 'semantic_conflict';
  /** 警告描述 */
  description: string;
}

/**
 * 评级类型
 */
export type CredibilityLevel = '非常可信' | '可信' | '可疑' | '高风险';

/**
 * 可信度评分报告
 */
export interface CredibilityReport {
  /** 病历ID */
  recordId: string;
  /** 综合可信度分数（0-100） */
  overallScore: number;
  /** 评级 */
  level: CredibilityLevel;
  /** 文本风格分数（0-100） */
  styleScore: number;
  /** 时序异常分数（0-100，分数越高越可疑） */
  temporalScore: number;
  /** 跨记录比对分数（0-100，分数越高越可疑） */
  crossRecordScore?: number;
  /** 语义一致性分数（0-100） */
  semanticScore?: number;
  /** 警告列表 */
  warnings: WarningSegment[];
  /** 详细分析结果 */
  details: DetailedAnalysis;
  /** 分析时间 */
  analyzedAt: string;
  /** 分析耗时（毫秒） */
  analysisTimeMs: number;
}

// ==================== CLI 配置 ====================

/**
 * CLI 配置选项
 */
export interface CliOptions {
  /** 输入文件或目录路径 */
  input: string;
  /** 输出文件路径 */
  output?: string;
  /** 输出格式 */
  format: 'md' | 'json';
  /** 详细程度 */
  detail: 'simple' | 'normal' | 'detailed';
  /** 跳过 LLM 语义分析 */
  noLlm: boolean;
  /** verbose 日志 */
  verbose: boolean;
  /** 评分阈值（可选） */
  threshold?: number;
}

// ==================== 导出类型映射 ====================

/**
 * 所有导出类型的映射（用于动态访问）
 */
export type TypeRegistry = {
  MedicalRecordInput: MedicalRecordInput;
  MedicalRecordVersion: MedicalRecordVersion;
  VocabularyFeatures: VocabularyFeatures;
  SentenceFeatures: SentenceFeatures;
  CharNgramFeatures: CharNgramFeatures;
  StyleFingerprint: StyleFingerprint;
  TemporalAnomaly: TemporalAnomaly;
  CrossRecordResult: CrossRecordResult;
  EditSimilarityResult: EditSimilarityResult;
  SemanticConsistencyResult: SemanticConsistencyResult;
  CredibilityReport: CredibilityReport;
  CliOptions: CliOptions;
};
