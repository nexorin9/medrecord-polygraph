# 病历测谎仪 (Medical Record Polygraph Detector)

用文本风格分析、时序异常检测和 LLM 语义一致性检测，发现电子病历中的伪造内容，输出可信度评分和详细分析报告，帮助质控科识别复制粘贴造假、代写、倒填时间等行为。

## 技术栈

- **运行时**：Node.js >= 18
- **语言**：TypeScript (ES2022)
- **CLI 框架**：commander / cliffy
- **日志**：chalk
- **LLM 调用**：Anthropic API / OpenAI API

## 功能特性

- **文本风格分析**：词汇丰富度、句子长度分布、字符级 N-gram 指纹
- **时序异常检测**：夜间修改比例、突击补写检测、修改间隔统计
- **跨记录风格比对**：同一医生多份病历风格一致性比对，检测代写
- **LLM 语义一致性**：检测主诉、现病史、诊断之间的逻辑矛盾
- **综合可信度评分**：加权评分 + 评级（非常可信/可信/可疑/高风险）
- **多格式报告**：Markdown 报告 + JSON 结构化输出

## 依赖要求

- **运行时**：Node.js >= 18
- **可选**：ANTHROPIC_API_KEY（用于 LLM 语义分析，不配置则自动跳过）

## 安装

```bash
# 克隆项目
git clone <repo-url>
cd medrecord-polygraph

# 安装依赖
npm install

# 构建
npm run build
```

## 首次使用

复制 `.env.example` 为 `.env`，填入 API 密钥：

```bash
cp .env.example .env
```

编辑 `.env`：

```env
ANTHROPIC_API_KEY=your-api-key-here
```

> 如不使用 LLM 语义分析，可运行 `node dist/index.js --no-llm ...`

## 使用方法

### 完整命令示例

```bash
# 分析单份病历（Markdown 报告）
node dist/index.js --input data/normal_record.json --output report.md

# 分析可疑病历（JSON 输出）
node dist/index.js --input data/suspicious_record.json --format json --output report.json

# 跳过 LLM 语义分析（离线模式，不调用 API）
node dist/index.js --input data/normal_record.json --no-llm --output report.md

# 详细输出（包含完整分析细节）
node dist/index.js --input data/suspicious_record.json --detail detailed --output report.md

# 分析整个目录（批量处理）
node dist/index.js --input ./data/ --output ./reports/

# 静默模式（减少输出）
node dist/index.js --input data/normal_record.json --verbose false --output report.md
```

### 命令行参数说明

| 参数 | 说明 | 示例 |
|------|------|------|
| `--input, -i` | 病历文件路径或目录 | `--input data/record.json` |
| `--output, -o` | 输出报告路径 | `--output report.md` |
| `--format, -f` | 输出格式：`md`（默认）或 `json` | `--format json` |
| `--detail, -d` | 详细程度：`simple`/`normal`/`detailed`（默认 normal） | `--detail detailed` |
| `--no-llm` | 跳过 LLM 语义分析（离线模式） | `--no-llm` |
| `--verbose, -v` | 显示详细日志（默认 true） | `--verbose false` |
| `--help, -h` | 显示帮助信息 | `--help` |
| `--version` | 显示版本号 | `--version` |

## 输入格式

病历 JSON 文件格式：

```json
{
  "id": "record_001",
  "patientId": "P12345",
  "doctorId": "D001",
  "content": "主诉：发热3天。\n现病史：患者3天前无明显诱因出现发热，体温最高39℃...",
  "timestamps": [
    "2024-01-15T08:30:00Z",
    "2024-01-15T09:15:00Z",
    "2024-01-15T22:30:00Z"
  ],
  "versions": [
    {
      "timestamp": "2024-01-15T08:30:00Z",
      "content": "主诉：发热3天..."
    },
    {
      "timestamp": "2024-01-15T09:15:00Z",
      "content": "主诉：发热3天。现病史：患者3天前无明显诱因出现发热..."
    }
  ]
}
```

## 输出说明

### 评分维度

| 维度 | 权重 | 说明 |
|------|------|------|
| 文本风格 | 30% | 词汇丰富度、句子结构、写作习惯一致性 |
| 时序异常 | 30% | 夜间修改、突击补写、时间间隔 |
| 跨记录比对 | 20% | 同一医生风格一致性 |
| 语义一致性 | 20% | 主诉-现病史-诊断逻辑矛盾 |

### 评级

| 评级 | 分数区间 | 说明 |
|------|----------|------|
| 非常可信 | 90-100 | 未检测到明显异常 |
| 可信 | 70-89 | 存在轻微异常 |
| 可疑 | 50-69 | 检测到多项异常 |
| 高风险 | <50 | 检测到严重异常 |

### 报告解读指南

#### Markdown 报告结构

```
# 病历可信度分析报告

## 基本信息
- 病历ID: record_001
- 患者ID: P12345
- 医生ID: D001
- 分析时间: 2024-01-15T10:30:00Z

## 综合评分
- **总分: 85/100**（可信）
- 文本风格: 28/30
- 时序异常: 27/30
- 跨记录比对: 18/20
- 语义一致性: 12/20

## 告警信息
⚠️ [轻度] 夜间修改比例偏高 (33%)
⚠️ [轻度] 词汇丰富度略低于基准

## 详细分析
### 文本风格分析
...
### 时序异常检测
...
```

#### 关键告警标志解读

| 告警类型 | 含义 | 建议操作 |
|----------|------|----------|
| `夜间修改比例偏高` | 存在 22:00-06:00 时段的修改记录 | 检查是否确为紧急情况或倒填时间 |
| `突击补写比例高` | 多处修改时间间隔异常短 | 核实病历书写时间线 |
| `词汇丰富度异常` | 写作风格与基准差异大 | 可能存在复制粘贴或代写 |
| `跨记录风格不一致` | 同一医生病历风格差异明显 | 排查是否存在他人代写 |
| `语义矛盾` | 主诉、现病史、诊断逻辑不一致 | 重点审查医疗逻辑 |
| `版本相似度高` | 相邻版本内容重复率高 | 可能存在机械复制粘贴 |

#### JSON 输出字段说明

```json
{
  "overallScore": 85,
  "rating": "可信",
  "styleScore": 28,
  "temporalScore": 27,
  "crossRecordScore": 18,
  "semanticScore": 12,
  "warnings": [
    {
      "type": "night_edit_ratio",
      "level": "warning",
      "message": "夜间修改比例偏高 (33%)",
      "value": 0.33
    }
  ],
  "details": {
    "vocabularyFeatures": { ... },
    "sentenceFeatures": { ... },
    "temporalAnomaly": { ... },
    "crossRecordResult": { ... },
    "semanticConsistency": { ... }
  }
}
```

## 项目结构

```
medrecord-polygraph/
├── src/
│   ├── analyzers/       # 分析器模块
│   ├── reporters/        # 报告生成器
│   ├── cli.ts           # CLI 参数解析
│   ├── index.ts         # 主入口
│   ├── llm.ts           # LLM API 封装
│   ├── logger.ts        # 日志模块
│   ├── scorer.ts        # 评分引擎
│   └── types.ts         # 类型定义
├── data/                # 示例数据
├── .env.example         # 环境变量示例
├── .gitignore
├── package.json
├── README.md
├── tsconfig.json
└── buymeacoffee.png     # 打赏图片
```

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
