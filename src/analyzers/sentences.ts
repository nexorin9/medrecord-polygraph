/**
 * 句子级特征分析器
 * Sentence-level Feature Analyzer
 *
 * 计算平均句子长度、主动句/被动句比例、医疗术语密度等句子特征
 */

import type { SentenceFeatures } from '../types.js';

/**
 * 中文被动句特征词
 */
const PASSIVE_MARKERS = ['被', '让', '受', '给', '叫', '由', '经', '为', '所'];

/**
 * 常用医疗术语表（约50个）
 */
const MEDICAL_TERMS = new Set([
  // 疾病/症状
  '感染', '炎症', '发烧', '发热', '咳嗽', '疼痛', '头痛', '腹痛', '胸痛', '背痛',
  '恶心', '呕吐', '腹泻', '便秘', '出血', '水肿', '昏迷', '休克', '窒息',
  // 诊断/检查
  '诊断', '治疗', '手术', '检查', '检验', '化验', '影像', '超声', 'CT', 'MRI',
  'X光', '心电图', '血压', '血糖', '血脂', '肝功能', '肾功能', '血常规', '尿常规',
  // 治疗相关
  '药物', '用药', '服药', '剂量', '输液', '注射', '手术', '麻醉', '放疗', '化疗',
  // 身体部位/系统
  '心脏', '肝脏', '肾脏', '肺', '胃', '肠', '脑', '神经', '血管', '血液',
  // 一般医疗词汇
  '病历', '医嘱', '处方', '患者', '病人', '门诊', '住院', '出院', '转科', '会诊',
  '抢救', '复苏', '体检', '随访', '复诊', '康复', '治愈', '好转', '恶化', '死亡'
]);

/**
 * 按标点符号分割句子
 * @param text 输入文本
 * @returns 句子数组
 */
export function splitSentences(text: string): string[] {
  if (!text || typeof text !== 'string') {
    return [];
  }

  // 按句号、感叹号、问号、分号分割
  const sentences = text.split(/[。！？；]/);

  // 过滤空句子并去除首尾空白
  return sentences
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

/**
 * 判断是否为被动句
 * @param sentence 句子
 * @returns 是否为被动句
 */
export function isPassiveSentence(sentence: string): boolean {
  if (!sentence || sentence.length === 0) {
    return false;
  }

  // 检查是否包含被动标记词
  for (const marker of PASSIVE_MARKERS) {
    if (sentence.includes(marker)) {
      return true;
    }
  }

  return false;
}

/**
 * 计算平均句子长度（字符数）
 * @param sentences 句子数组
 * @returns 平均长度
 */
export function calculateAvgSentenceLength(sentences: string[]): number {
  if (!sentences || sentences.length === 0) {
    return 0;
  }

  const totalLength = sentences.reduce((sum, s) => sum + s.length, 0);
  return totalLength / sentences.length;
}

/**
 * 计算医疗术语密度
 * @param text 输入文本
 * @returns 医疗术语密度和数量
 */
export function calculateMedicalTermDensity(text: string): { density: number; count: number } {
  if (!text || text.length === 0) {
    return { density: 0, count: 0 };
  }

  // 简单的医疗术语匹配（按字符序列匹配）
  let termCount = 0;
  const textLower = text;

  for (const term of MEDICAL_TERMS) {
    // 使用正则匹配完整术语（考虑可能的括号或标点间隔）
    const regex = new RegExp(term, 'g');
    const matches = textLower.match(regex);
    if (matches) {
      termCount += matches.length;
    }
  }

  // 密度 = 医疗术语数 / 总字符数 * 100（以百分比表示，再归一化到0-1）
  const density = Math.min(termCount / text.length * 10, 1);

  return { density, count: termCount };
}

/**
 * 分析文本的句子特征
 * @param text 输入文本
 * @returns SentenceFeatures 句子分析特征
 */
export function analyzeSentences(text: string): SentenceFeatures {
  if (!text || typeof text !== 'string') {
    return {
      avgSentenceLength: 0,
      totalSentences: 0,
      activeSentenceRatio: 0,
      passiveSentenceRatio: 0,
      medicalTermDensity: 0,
      medicalTermCount: 0
    };
  }

  const sentences = splitSentences(text);
  const totalSentences = sentences.length;

  if (totalSentences === 0) {
    return {
      avgSentenceLength: 0,
      totalSentences: 0,
      activeSentenceRatio: 0,
      passiveSentenceRatio: 0,
      medicalTermDensity: 0,
      medicalTermCount: 0
    };
  }

  // 统计被动句数量
  let passiveCount = 0;
  for (const sentence of sentences) {
    if (isPassiveSentence(sentence)) {
      passiveCount++;
    }
  }

  const activeCount = totalSentences - passiveCount;
  const passiveSentenceRatio = passiveCount / totalSentences;
  const activeSentenceRatio = activeCount / totalSentences;

  // 计算平均句子长度
  const avgSentenceLength = calculateAvgSentenceLength(sentences);

  // 计算医疗术语密度
  const { density, count } = calculateMedicalTermDensity(text);

  return {
    avgSentenceLength,
    totalSentences,
    activeSentenceRatio,
    passiveSentenceRatio,
    medicalTermDensity: density,
    medicalTermCount: count
  };
}

export default analyzeSentences;
