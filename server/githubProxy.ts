import type { GitHubFileEntry, GitHubRepoInfo, Language } from '../src/types/opstwin.ts';

const EXTENSION_TO_LANGUAGE: Record<string, Language> = {
  '.py': 'python',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.java': 'java',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.h': 'cpp',
};

export function parseGitHubRepoUrl(rawUrl: string): { owner: string; repo: string } {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://github.com/${trimmed}`);
  } catch {
    throw new Error('Invalid GitHub repository URL.');
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') {
    throw new Error('Only https://github.com/<owner>/<repo> URLs are permitted.');
  }

  const parts = parsed.pathname
    .replace(/\.git$/, '')
    .split('/')
    .filter(Boolean);

  if (parts.length < 2) {
    throw new Error('Repository URL must include both owner and repository name.');
  }

  const owner = parts[0];
  const repo = parts[1];
  const validSlug = /^[a-zA-Z0-9._-]+$/;
  if (!validSlug.test(owner) || !validSlug.test(repo)) {
    throw new Error('Repository owner or name contains invalid characters.');
  }

  return { owner, repo };
}

function buildHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'OpsTwin-AI-Debugger',
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

export async function fetchGitHubRepoTree(
  repoUrl: string,
  token?: string
): Promise<GitHubRepoInfo> {
  const { owner, repo } = parseGitHubRepoUrl(repoUrl);
  const headers = buildHeaders(token);

  const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (!metaRes.ok) {
    if (metaRes.status === 404) {
      throw new Error(
        `Repository ${owner}/${repo} not found. If it is private, provide a GitHub Personal Access Token.`
      );
    }
    if (metaRes.status === 401 || metaRes.status === 403) {
      throw new Error(
        'GitHub API authentication failed or rate limit reached. Provide a valid Personal Access Token.'
      );
    }
    throw new Error(`GitHub API error (${metaRes.status}).`);
  }

  const meta = (await metaRes.json()) as {
    default_branch?: string;
    description?: string | null;
    stargazers_count?: number;
    private?: boolean;
  };

  const defaultBranch = meta.default_branch || 'main';
  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    { headers }
  );

  if (!treeRes.ok) {
    throw new Error(`Unable to read repository file tree (${treeRes.status}).`);
  }

  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string; size?: number }>;
  };

  const files: GitHubFileEntry[] = [];
  for (const item of treeData.tree ?? []) {
    if (item.type !== 'blob' || !item.path) continue;
    const dotIdx = item.path.lastIndexOf('.');
    if (dotIdx === -1) continue;
    const ext = item.path.slice(dotIdx).toLowerCase();
    const language = EXTENSION_TO_LANGUAGE[ext];
    if (!language) continue;
    if ((item.size ?? 0) > 200_000) continue; // skip oversized files
    files.push({
      path: item.path,
      size: item.size ?? 0,
      language,
    });
    if (files.length >= 150) break;
  }

  return {
    owner,
    repo,
    defaultBranch,
    description: meta.description ?? '',
    stars: meta.stargazers_count ?? 0,
    isPrivate: Boolean(meta.private),
    files,
  };
}

export async function fetchGitHubFileContent(params: {
  repoUrl: string;
  filePath: string;
  branch?: string;
  token?: string;
}): Promise<string> {
  const { owner, repo } = parseGitHubRepoUrl(params.repoUrl);
  const cleanPath = params.filePath.replace(/^\/+/, '');
  if (!cleanPath || cleanPath.includes('..')) {
    throw new Error('Invalid file path.');
  }

  const headers = buildHeaders(params.token);
  const refParam = params.branch ? `?ref=${encodeURIComponent(params.branch)}` : '';
  const encodedSegments = cleanPath.split('/').map(encodeURIComponent).join('/');
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${encodedSegments}${refParam}`;

  const res = await fetch(apiUrl, { headers });
  if (!res.ok) {
    throw new Error(`Failed to import ${cleanPath} from GitHub (${res.status}).`);
  }

  const payload = (await res.json()) as {
    content?: string;
    encoding?: string;
    download_url?: string;
  };

  if (payload.content && payload.encoding === 'base64') {
    return Buffer.from(payload.content.replace(/\n/g, ''), 'base64').toString('utf-8');
  }

  if (payload.download_url && payload.download_url.startsWith('https://raw.githubusercontent.com/')) {
    const rawRes = await fetch(payload.download_url, { headers });
    if (!rawRes.ok) {
      throw new Error(`Failed to fetch raw file (${rawRes.status}).`);
    }
    return await rawRes.text();
  }

  throw new Error('Unable to decode GitHub file content.');
}
