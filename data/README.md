# 示例数据说明

本目录包含用于演示病历测谎仪分析功能的示例病历数据。

## 文件说明

### normal_record.json
**正常病历示例** - 一份典型的住院病历，包含：
- 完整的现病史、既往史、体格检查、入院诊断、诊疗经过
- 时间戳分布在正常工作时间（08:30 - 16:30）
- 版本间有合理的渐进式修改
- 词汇丰富、句式多样

**预期分析结果**：整体可信度较高，风格分数、时序分数均在正常范围。

### suspicious_record.json
**可疑病历示例** - 模拟存在以下可疑特征的病历：
- 所有时间戳集中在凌晨 02:15 - 02:50（夜间突击补写）
- 10 个版本在 35 分钟内完成，每次修改间隔仅 4 分钟
- 版本间内容高度相似，存在大量复制粘贴
- 病历内容较为简略，词汇丰富度偏低

**预期分析结果**：
- 时序异常分数：高（集中度分数高，夜间修改比例 100%）
- 风格分数：偏低（词汇丰富度低，句式单一）
- 编辑相似度：高（相邻版本间相似度极高）

## 数据格式

示例数据符合 `MedicalRecordInput` 接口定义：

```typescript
{
  id: string;           // 病历唯一标识
  patientId: string;     // 患者ID
  doctorId: string;     // 医生ID
  content: string;      // 当前病历内容
  timestamps: string[]; // 修改时间戳数组（ISO 8601）
  versions?: Array<{     // 可选：病历版本历史
    timestamp: string;
    content: string;
  }>;
}
```

## 使用方法

```bash
# 分析正常病历
node dist/index.js --input data/normal_record.json --output dist/report_normal.md

# 分析可疑病历
node dist/index.js --input data/suspicious_record.json --output dist/report_suspicious.md

# JSON 格式输出
node dist/index.js --input data/suspicious_record.json --format json --output dist/report_suspicious.json
```
