export type Language = 'python' | 'javascript' | 'java' | 'cpp';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

export type IssueCategory = 'syntax' | 'logic' | 'performance' | 'security';

export interface CodeIssue {
  id: string;
  line: number;
  endLine?: number;
  category: IssueCategory;
  severity: Severity;
  title: string;
  description: string;
  rootCause: string;
  suggestion: string;
}

export interface QualityScore {
  overall: number;
  readability: number;
  performance: number;
  maintainability: number;
  security: number;
  errorHandling: number;
  rationale: string;
}

export interface AnalysisResponse {
  summary: string;
  issues: CodeIssue[];
  qualityScore: QualityScore;
}

export interface CodeModification {
  line: number;
  changeType: 'added' | 'modified' | 'removed';
  summary: string;
  explanation: string;
}

export interface DebugResponse {
  rootCauseAnalysis: string;
  fixedCode: string;
  modifications: CodeModification[];
  whyPreviousFailed?: string;
  confidenceNote: string;
}

export interface TestCase {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
}

export interface TestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  error?: string;
  durationMs: number;
}

export interface ExecutionResult {
  success: boolean;
  allPassed: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  engine: 'web-worker' | 'safe-ast-sandbox';
  testResults: TestCaseResult[];
  unsupportedNotice?: string;
}

export interface VerificationResult {
  verified: boolean;
  verdict: string;
  testAnalysis: string;
  remainingRisks: string[];
  nextCorrectionHint: string;
}

export interface DebugAttempt {
  attemptNumber: number;
  timestamp: string;
  whyPreviousFailed?: string;
  rootCauseAnalysis: string;
  fixedCode: string;
  modifications: CodeModification[];
  executionResult?: ExecutionResult;
  verification?: VerificationResult;
  status: 'running' | 'passed' | 'failed' | 'error';
}

export interface SecurityVulnerability {
  id: string;
  line: number;
  type: string;
  severity: Severity;
  title: string;
  evidence: string;
  impact: string;
  recommendation: string;
  patchedSnippet: string;
}

export interface SecurityReport {
  riskLevel: 'Critical' | 'High' | 'Medium' | 'Low' | 'Clean';
  securityScore: number;
  summary: string;
  vulnerabilities: SecurityVulnerability[];
}

export type SessionStatus = 'Analyzed' | 'Debugging' | 'Verified' | 'Failed';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface ProjectSession {
  id: string;
  ownerId?: string;
  name: string;
  language: Language;
  source: 'manual' | 'upload' | 'github' | 'demo';
  repoUrl?: string;
  filePath?: string;
  originalCode: string;
  fixedCode?: string;
  testCases: TestCase[];
  analysisSummary?: string;
  issues: CodeIssue[];
  qualityScore?: QualityScore;
  attempts: DebugAttempt[];
  securityReport?: SecurityReport;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperSettings {
  theme: 'dark' | 'midnight' | 'light';
  defaultLanguage: Language;
  autoSelfCorrect: boolean;
  maxRetryAttempts: number;
  showLineNumbers: boolean;
  tabSize: 2 | 4;
  autoSecurityScan: boolean;
}

export interface DemoExample {
  id: string;
  title: string;
  subtitle: string;
  language: Language;
  fileName: string;
  bugType: string;
  severity: Severity;
  brokenCode: string;
  testCases: TestCase[];
  harnessNote: string;
}

export interface GitHubFileEntry {
  path: string;
  size: number;
  language: Language;
}

export interface GitHubRepoInfo {
  owner: string;
  repo: string;
  defaultBranch: string;
  description: string;
  stars: number;
  isPrivate: boolean;
  files: GitHubFileEntry[];
}
