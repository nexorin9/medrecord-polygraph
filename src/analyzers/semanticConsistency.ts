/**
 * LLM 语义一致性检测
 * Medical Record Polygraph - Semantic Consistency Analyzer
 *
 * 通过提示词模板调用 LLM 检测病历中主诉、现病史、诊断之间的逻辑矛盾
 */

import type {
  MedicalRecordInput,
  SemanticConsistencyResult,
  SemanticInconsistency,
} from '../types.js';

// ==================== 医疗术语标准化 ====================

/**
 * 常见症状词标准化映射
 */
const SYMPTOM_NORMALIZATION: Record<string, string> = {
  '发烧': '发热',
  '高烧': '发热',
  '低烧': '发热',
  '肚子疼': '腹痛',
  '胃疼': '腹痛',
  '头疼': '头痛',
  '头昏': '头晕',
  '拉肚子': '腹泻',
  '拉稀': '腹泻',
  '咳嗽': '咳嗽',
  '气喘': '喘息',
  '胸闷': '胸闷',
  '乏力': '乏力',
  '恶心': '恶心',
  '呕吐': '呕吐',
  '失眠': '失眠',
  '胃口不好': '食欲减退',
  '吃不下': '食欲减退',
};

/**
 * 常见诊断词标准化映射
 */
const DIAGNOSIS_NORMALIZATION: Record<string, string> = {
  '上感': '上呼吸道感染',
  '感冒': '上呼吸道感染',
  '流感': '流行性感冒',
  '肺炎': '肺炎',
  '支气管炎': '支气管炎',
  '胃炎': '胃炎',
  '肠炎': '肠炎',
  '高血压': '高血压',
  '糖尿病': '糖尿病',
};

/**
 * 医疗术语标准化函数
 * 将病历中的非标准术语映射为标准术语
 */
export function normalizeMedicalTerms(text: string): string {
  let normalized = text;

  // 标准化症状词
  for (const [variant, standard] of Object.entries(SYMPTOM_NORMALIZATION)) {
    normalized = normalized.replace(new RegExp(variant, 'g'), standard);
  }

  // 标准化诊断词
  for (const [variant, standard] of Object.entries(DIAGNOSIS_NORMALIZATION)) {
    normalized = normalized.replace(new RegExp(variant, 'g'), standard);
  }

  return normalized;
}

// ==================== 提示词模板 ====================

/**
 * 构建语义一致性检测提示词
 */
function buildPrompt(record: MedicalRecordInput): string {
  const normalizedContent = normalizeMedicalTerms(record.content);

  return `你是一位资深的医疗质控专家。请分析以下电子病历，检测其中是否存在逻辑矛盾。

## 病历信息
- 病历ID: ${record.id}
- 患者ID: ${record.patientId}
- 医生ID: ${record.doctorId}

## 病历内容
${normalizedContent}

## 分析要求
请从以下维度进行语义一致性检查：

1. **诊断与症状矛盾**：诊断的疾病是否与主诉和现病史的症状一致？
   - 例如：诊断"肺炎"但病历中无咳嗽/发热等症状
   - 例如：诊断"高血压"但无血压测量记录

2. **时间线矛盾**：发病时间、持续时间、入院时间等是否存在逻辑冲突？
   - 例如："持续3天"但后面说"2小时前突然发病"

3. **用药与诊断矛盾**：所使用药物是否与诊断的疾病相符？
   - 例如：诊断"细菌性肺炎"但未使用抗生素

4. **检查结果矛盾**：实验室检查、影像学检查结果是否与诊断一致？

## 输出格式
请以JSON格式输出分析结果，格式如下：
{
  "llmScore": 0-100的可信度分数（越高表示逻辑越一致）,
  "inconsistencies": [
    {
      "type": "diagnosis_conflict|timeline_conflict|symptom_contradiction|medication_conflict",
      "description": "矛盾的具体描述",
      "relatedText": "涉及矛盾的相关原文",
      "severity": 0-1的矛盾严重程度
    }
  ],
  "hasLogicalConflict": true或false
}

请直接输出JSON，不要包含任何其他文字。`;
}

// ==================== 结果解析 ====================

/**
 * 从 LLM 输出中解析 JSON 结果
 */
function parseLLMOutput(output: string): Partial<SemanticConsistencyResult> {
  try {
    // 尝试提取 JSON 块
    const jsonMatch = output.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { error: '无法从LLM输出中提取JSON' };
    }

    const parsed = JSON.parse(jsonMatch[0]);

    // 验证并规范化字段
    const result: Partial<SemanticConsistencyResult> = {
      llmScore: typeof parsed.llmScore === 'number' ? Math.max(0, Math.min(100, parsed.llmScore)) : 75,
      inconsistencies: Array.isArray(parsed.inconsistencies)
        ? parsed.inconsistencies.filter((item: unknown) =>
            typeof item === 'object' &&
            item !== null &&
            'type' in item &&
            'description' in item
          ).map((item: Record<string, unknown>) => ({
            type: ['diagnosis_conflict', 'timeline_conflict', 'symptom_contradication', 'medication_conflict'].includes(item.type as string)
              ? item.type as SemanticInconsistency['type']
              : 'diagnosis_conflict',
            description: String(item.description || ''),
            relatedText: String(item.relatedText || ''),
            severity: typeof item.severity === 'number' ? Math.max(0, Math.min(1, item.severity)) : 0.5,
          }))
        : [],
      hasLogicalConflict: Boolean(parsed.hasLogicalConflict),
    };

    return result;
  } catch {
    return { error: `JSON解析失败: ${output.substring(0, 100)}` };
  }
}

// ==================== LLM 调用接口 ====================

/**
 * LLM 调用函数类型（将由 llm.ts 实现）
 */
export type LlmCaller = (
  prompt: string,
  systemPrompt?: string
) => Promise<{ content: string; error?: string }>;

// ==================== 主分析函数 ====================

/**
 * 默认降级分数（LLM 不可用时返回）
 */
const DEFAULT_SEMANTIC_SCORE = 75;

/**
 * 执行语义一致性分析
 *
 * @param record 病历输入
 * @param llmCaller LLM 调用函数（可选，如未提供则使用降级逻辑）
 * @returns 语义一致性检测结果
 */
export async function analyzeSemanticConsistency(
  record: MedicalRecordInput,
  llmCaller?: LlmCaller
): Promise<SemanticConsistencyResult> {
  const startTime = Date.now();

  // 如果没有提供 LLM 调用器，使用降级逻辑
  if (!llmCaller) {
    return {
      llmScore: DEFAULT_SEMANTIC_SCORE,
      inconsistencies: [],
      hasLogicalConflict: false,
    };
  }

  try {
    const prompt = buildPrompt(record);
    const systemPrompt = '你是一位专业的医疗质控专家，擅长发现病历中的逻辑矛盾。';

    const response = await llmCaller(prompt, systemPrompt);

    if (response.error) {
      return {
        llmScore: DEFAULT_SEMANTIC_SCORE,
        inconsistencies: [],
        hasLogicalConflict: false,
        error: response.error,
      };
    }

    const parsed = parseLLMOutput(response.content);

    return {
      llmScore: parsed.llmScore ?? DEFAULT_SEMANTIC_SCORE,
      inconsistencies: parsed.inconsistencies ?? [],
      hasLogicalConflict: parsed.hasLogicalConflict ?? false,
      error: parsed.error,
    };
  } catch (err) {
    return {
      llmScore: DEFAULT_SEMANTIC_SCORE,
      inconsistencies: [],
      hasLogicalConflict: false,
      error: err instanceof Error ? err.message : '未知错误',
    };
  }
}

// ==================== 便捷分析函数（批量） ====================

/**
 * 批量分析多个病历的语义一致性
 *
 * @param records 病历数组
 * @param llmCaller LLM 调用函数
 * @param concurrency 最大并发数（默认1）
 * @returns 各病历的分析结果
 */
export async function analyzeBatchSemanticConsistency(
  records: MedicalRecordInput[],
  llmCaller: LlmCaller,
  concurrency: number = 1
): Promise<SemanticConsistencyResult[]> {
  const results: SemanticConsistencyResult[] = [];
  const queue = [...records];
  const executing: Promise<void>[] = [];

  while (queue.length > 0 || executing.length > 0) {
    // 填充执行队列
    while (queue.length > 0 && executing.length < concurrency) {
      const record = queue.shift()!;
      const promise = analyzeSemanticConsistency(record, llmCaller)
        .then((result) => {
          results.push(result);
        })
        .finally(() => {
          const index = executing.indexOf(promise);
          if (index > -1) executing.splice(index, 1);
        });
      executing.push(promise);
    }

    // 等待一个完成
    if (executing.length > 0) {
      await Promise.race(executing);
    }
  }

  return results;
}
