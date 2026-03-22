# Medical Record Polygraph Detector

A tool that uses text style analysis, temporal anomaly detection, and LLM semantic consistency checking to discover fabricated content in electronic medical records. It outputs credibility scores and detailed analysis reports, helping the quality control department identify behaviors such as copy-paste fraud, ghostwriting, and backdating.

## Tech Stack

- **Runtime**: Node.js >= 18
- **Language**: TypeScript (ES2022)
- **CLI Framework**: commander / cliffy
- **Logging**: chalk
- **LLM Invocation**: Anthropic API / OpenAI API

## Features

- **Text Style Analysis**: Vocabulary richness, sentence length distribution, character-level N-gram fingerprints
- **Temporal Anomaly Detection**: Night edit ratio, sudden completion detection, modification interval statistics
- **Cross-Record Style Comparison**: Style consistency comparison of multiple records from the same doctor to detect ghostwriting
- **LLM Semantic Consistency**: Detecting logical contradictions between chief complaint, history of present illness, and diagnosis
- **Comprehensive Credibility Scoring**: Weighted scoring + rating (Very Trustworthy / Trustworthy / Suspicious / High Risk)
- **Multi-format Reports**: Markdown report + JSON structured output

## Requirements

- **Runtime**: Node.js >= 18
- **Optional**: ANTHROPIC_API_KEY (for LLM semantic analysis; if not configured, it will be automatically skipped)

## Installation

```bash
# Clone the project
git clone <repo-url>
cd medrecord-polygraph

# Install dependencies
npm install

# Build
npm run build
```

## First-time Use

Copy `.env.example` to `.env` and fill in your API key:

```bash
cp .env.example .env
```

Edit `.env`:

```env
ANTHROPIC_API_KEY=your-api-key-here
```

> If you don't need LLM semantic analysis, you can run `node dist/index.js --no-llm ...`

## Usage

### Complete Command Examples

```bash
# Analyze a single medical record (Markdown report)
node dist/index.js --input data/normal_record.json --output report.md

# Analyze a suspicious record (JSON output)
node dist/index.js --input data/suspicious_record.json --format json --output report.json

# Skip LLM semantic analysis (offline mode, no API calls)
node dist/index.js --input data/normal_record.json --no-llm --output report.md

# Detailed output (includes complete analysis details)
node dist/index.js --input data/suspicious_record.json --detail detailed --output report.md

# Analyze an entire directory (batch processing)
node dist/index.js --input ./data/ --output ./reports/

# Silent mode (reduced output)
node dist/index.js --input data/normal_record.json --verbose false --output report.md
```

### Command Line Arguments

| Argument | Description | Example |
|----------|-------------|---------|
| `--input, -i` | Path to medical record file or directory | `--input data/record.json` |
| `--output, -o` | Output report path | `--output report.md` |
| `--format, -f` | Output format: `md` (default) or `json` | `--format json` |
| `--detail, -d` | Detail level: `simple`/`normal`/`detailed` (default: normal) | `--detail detailed` |
| `--no-llm` | Skip LLM semantic analysis (offline mode) | `--no-llm` |
| `--verbose, -v` | Show detailed logs (default: true) | `--verbose false` |
| `--help, -h` | Show help information | `--help` |
| `--version` | Show version number | `--version` |

## Input Format

Medical record JSON file format:

```json
{
  "id": "record_001",
  "patientId": "P12345",
  "doctorId": "D001",
  "content": "Chief complaint: fever for 3 days.\nHistory of present illness: Patient developed fever 3 days ago without obvious cause, highest temperature 39°C...",
  "timestamps": [
    "2024-01-15T08:30:00Z",
    "2024-01-15T09:15:00Z",
    "2024-01-15T22:30:00Z"
  ],
  "versions": [
    {
      "timestamp": "2024-01-15T08:30:00Z",
      "content": "Chief complaint: fever for 3 days..."
    },
    {
      "timestamp": "2024-01-15T09:15:00Z",
      "content": "Chief complaint: fever for 3 days. History of present illness: Patient developed fever 3 days ago without obvious cause..."
    }
  ]
}
```

## Output Description

### Scoring Dimensions

| Dimension | Weight | Description |
|-----------|--------|-------------|
| Text Style | 30% | Vocabulary richness, sentence structure, writing habit consistency |
| Temporal Anomaly | 30% | Night edits, sudden completion, time intervals |
| Cross-Record Comparison | 20% | Same doctor's style consistency |
| Semantic Consistency | 20% | Chief complaint - History of present illness - Diagnosis logical contradictions |

### Ratings

| Rating | Score Range | Description |
|--------|-------------|-------------|
| Very Trustworthy | 90-100 | No obvious anomalies detected |
| Trustworthy | 70-89 | Minor anomalies exist |
| Suspicious | 50-69 | Multiple anomalies detected |
| High Risk | <50 | Serious anomalies detected |

### Report Interpretation Guide

#### Markdown Report Structure

```
# Medical Record Credibility Analysis Report

## Basic Information
- Record ID: record_001
- Patient ID: P12345
- Doctor ID: D001
- Analysis Time: 2024-01-15T10:30:00Z

## Overall Score
- **Total Score: 85/100** (Trustworthy)
- Text Style: 28/30
- Temporal Anomaly: 27/30
- Cross-Record Comparison: 18/20
- Semantic Consistency: 12/20

## Warnings
⚠️ [Minor] Night edit ratio is high (33%)
⚠️ [Minor] Vocabulary richness slightly below baseline

## Detailed Analysis
### Text Style Analysis
...
### Temporal Anomaly Detection
...
```

#### Warning Flag Interpretation

| Warning Type | Meaning | Recommended Action |
|--------------|---------|-------------------|
| `High night edit ratio` | Edits exist during 22:00-06:00 period | Check if it was an emergency or backdating |
| `High sudden completion ratio` | Multiple edit time intervals are abnormally short | Verify the medical record writing timeline |
| `Abnormal vocabulary richness` | Writing style differs significantly from baseline | May indicate copy-paste or ghostwriting |
| `Inconsistent cross-record style` | Same doctor's medical records have significantly different styles | Investigate possible ghostwriting by others |
| `Semantic contradiction` | Chief complaint, history of present illness, diagnosis are logically inconsistent | Focus on reviewing medical logic |
| `High version similarity` | High content repetition rate between adjacent versions | May indicate mechanical copy-paste |

#### JSON Output Field Description

```json
{
  "overallScore": 85,
  "rating": "Trustworthy",
  "styleScore": 28,
  "temporalScore": 27,
  "crossRecordScore": 18,
  "semanticScore": 12,
  "warnings": [
    {
      "type": "night_edit_ratio",
      "level": "warning",
      "message": "Night edit ratio is high (33%)",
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

## Project Structure

```
medrecord-polygraph/
├── src/
│   ├── analyzers/       # Analyzer modules
│   ├── reporters/       # Report generators
│   ├── cli.ts           # CLI argument parsing
│   ├── index.ts         # Main entry point
│   ├── llm.ts           # LLM API wrapper
│   ├── logger.ts        # Logging module
│   ├── scorer.ts        # Scoring engine
│   └── types.ts         # Type definitions
├── data/                # Sample data
├── .env.example         # Environment variables example
├── .gitignore
├── package.json
├── README.md
├── tsconfig.json
└── buymeacoffee.png     # Donation image
```

## License

MIT
