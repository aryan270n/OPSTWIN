import React, { useState } from 'react';
import {
  CheckCircle2,
  FileCode2,
  GitBranch,
  KeyRound,
  Loader2,
  SearchCode,
  Wrench,
  X,
} from 'lucide-react';
import type { AnalysisResponse, DebugResponse, GitHubFileEntry, GitHubRepoInfo } from '../types/opstwin';
import { apiClient } from '../utils/apiClient';
import { DiffViewer } from './DiffViewer';

interface GitHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportFile: (payload: {
    repoUrl: string;
    filePath: string;
    language: GitHubFileEntry['language'];
    code: string;
    fixedCode?: string;
    analysis?: AnalysisResponse;
  }) => void;
}

export const GitHubModal: React.FC<GitHubModalProps> = ({
  isOpen,
  onClose,
  onImportFile,
}) => {
  const [repoUrl, setRepoUrl] = useState('https://github.com/octocat/Hello-World');
  const [token, setToken] = useState('');
  const [repoInfo, setRepoInfo] = useState<GitHubRepoInfo | null>(null);
  const [selectedFile, setSelectedFile] = useState<GitHubFileEntry | null>(null);
  const [fileCode, setFileCode] = useState<string>('');
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [suggestedFix, setSuggestedFix] = useState<DebugResponse | null>(null);

  const [isLoadingRepo, setIsLoadingRepo] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isAuthenticated = Boolean(token.trim());

  const handleLoadRepo = async () => {
    setIsLoadingRepo(true);
    setError(null);
    setRepoInfo(null);
    setSelectedFile(null);
    setFileCode('');
    setAnalysis(null);
    setSuggestedFix(null);
    try {
      const info = await apiClient.fetchGitHubTree(repoUrl, token || undefined);
      setRepoInfo(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch repository.');
    } finally {
      setIsLoadingRepo(false);
    }
  };

  const handleSelectFile = async (entry: GitHubFileEntry) => {
    if (!repoInfo) return;
    setSelectedFile(entry);
    setIsLoadingFile(true);
    setError(null);
    setAnalysis(null);
    setSuggestedFix(null);
    try {
      const { content } = await apiClient.fetchGitHubFile(
        repoUrl,
        entry.path,
        repoInfo.defaultBranch,
        token || undefined
      );
      setFileCode(content);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file content.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleAnalyzeAndPreviewFix = async () => {
    if (!selectedFile || !fileCode.trim()) return;
    setIsAnalyzing(true);
    setError(null);
    try {
      const anal = await apiClient.analyzeCode(fileCode, selectedFile.language);
      setAnalysis(anal);
      const fix = await apiClient.debugCode({
        code: fileCode,
        language: selectedFile.language,
        issues: anal.issues,
        attemptNumber: 1,
      });
      setSuggestedFix(fix);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI analysis failed for GitHub file.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-3">
            <GitBranch className="w-5 h-5 text-violet-400" />
            <div>
              <h2 id="github-modal-title" className="text-base font-semibold text-[var(--text-primary)]">
                GitHub Repository Integration
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {isAuthenticated
                  ? 'Authenticated with session Personal Access Token (memory-only)'
                  : 'Not Authenticated · Public Read-Only Mode (enter a token for private repositories)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub modal"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Repo URL & Optional PAT */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-6">
              <label
                htmlFor="gh-repo-url"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                GitHub Repository URL
              </label>
              <input
                id="gh-repo-url"
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="gh-token"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Personal Access Token (Optional, memory-only)
              </label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="gh-token"
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_... (for private repos)"
                  className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleLoadRepo}
                disabled={isLoadingRepo || !repoUrl.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isLoadingRepo && <Loader2 className="w-4 h-4 animate-spin" />}
                Fetch Files
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          {repoInfo && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* File List */}
              <div className="lg:col-span-4 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-code)] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-between">
                  <span>
                    {repoInfo.owner}/{repoInfo.repo} ({repoInfo.defaultBranch})
                  </span>
                  <span className="font-mono text-[var(--text-muted)] tabular-nums">
                    {repoInfo.files.length} files
                  </span>
                </div>

                {repoInfo.files.length === 0 ? (
                  <p className="p-4 text-xs text-[var(--text-muted)]">
                    No .py, .js, .java, or .cpp source files found in this repository.
                  </p>
                ) : (
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {repoInfo.files.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => handleSelectFile(f)}
                        className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          selectedFile?.path === f.path
                            ? 'bg-blue-600/20 text-blue-300'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate font-mono">{f.path}</span>
                        </span>
                        <span className="uppercase font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                          {f.language}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* File Preview & AI Suggested Modification Preview */}
              <div className="lg:col-span-8 space-y-4">
                {!selectedFile ? (
                  <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-code)] p-10 text-center text-xs text-[var(--text-muted)]">
                    Select a source file on the left to inspect its contents, run AI analysis, and preview modifications before applying.
                  </div>
                ) : isLoadingFile ? (
                  <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-code)] p-10 text-center">
                    <Loader2 className="w-5 h-5 animate-spin text-blue-400 mx-auto" />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs font-mono text-[var(--text-primary)]">
                        {selectedFile.path}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAnalyzeAndPreviewFix}
                          disabled={isAnalyzing}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-blue-600 hover:text-white transition-colors cursor-pointer"
                        >
                          {isAnalyzing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <SearchCode className="w-3.5 h-3.5" />
                          )}
                          {isAnalyzing ? 'Analyzing...' : 'Analyze & Preview Fix'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onImportFile({
                              repoUrl,
                              filePath: selectedFile.path,
                              language: selectedFile.language,
                              code: fileCode,
                              fixedCode: suggestedFix?.fixedCode,
                              analysis: analysis ?? undefined,
                            });
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-500 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {suggestedFix ? 'Apply Patch & Open Workspace' : 'Import to Workspace'}
                        </button>
                      </div>
                    </div>

                    {suggestedFix ? (
                      <div className="space-y-3">
                        <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] text-xs text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 mr-1.5">
                            <Wrench className="w-3.5 h-3.5 text-blue-400" />
                            Preview Modifications ({analysis?.issues.length ?? 0} issues):
                          </span>
                          {suggestedFix.rootCauseAnalysis}
                        </div>
                        <DiffViewer
                          originalCode={fileCode}
                          fixedCode={suggestedFix.fixedCode}
                          originalLabel="GitHub Original"
                          fixedLabel="Suggested Patch Preview"
                        />
                      </div>
                    ) : (
                      <pre className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] font-mono text-xs text-[var(--text-primary)] overflow-auto max-h-[320px]">
                        {fileCode}
                      </pre>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
