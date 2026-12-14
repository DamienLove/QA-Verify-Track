import { Repository, GlobalSettings, Test } from '../types';

const normalizeCheckedBuilds = (builds?: string[]) => {
  const normalized = (builds || [])
    .map((value) => (value ?? '').toString().trim())
    .filter(Boolean);
  const unique = Array.from(new Set(normalized));
  unique.sort((a, b) => {
    const aNum = parseInt(a, 10);
    const bNum = parseInt(b, 10);
    if (Number.isNaN(aNum) && Number.isNaN(bNum)) return a.localeCompare(b);
    if (Number.isNaN(aNum)) return 1;
    if (Number.isNaN(bNum)) return -1;
    return aNum - bNum;
  });
  return unique;
};

const normalizeTest = (test: Test): Test => {
  const checkedBuilds = normalizeCheckedBuilds(
    test.checkedBuilds ?? (test.lastCheckedBuild ? [test.lastCheckedBuild] : [])
  );
  const lastCheckedBuild = checkedBuilds.length ? checkedBuilds[checkedBuilds.length - 1] : undefined;
  return { ...test, checkedBuilds, lastCheckedBuild };
};

const normalizeTests = (tests?: Test[]) => (tests ?? []).map(normalizeTest);

const getCheckedBuilds = (test: Test) =>
  normalizeCheckedBuilds(test.checkedBuilds ?? (test.lastCheckedBuild ? [test.lastCheckedBuild] : []));

const getLatestCheckedBuild = (test: Test) => {
  const builds = getCheckedBuilds(test);
  return builds.length ? builds[builds.length - 1] : undefined;
};

const normalizeRepos = (repos: Repository[]): Repository[] =>
  repos.map((repo) => ({
    ...repo,
    apps: (repo.apps || []).map((app, index) => ({
      ...app,
      id: app.id || `${repo.id || repo.name || 'repo'}-app-${index}`,
      platform: app.platform || 'android',
      buildNumber: (app.buildNumber ?? '1').toString().trim() || '1',
    })),
    tests: normalizeTests(repo.tests),
  }));

const parseBuildNumber = (value?: string | null) => {
  if (!value) return null;
  const match = value.match(/(\d+)/);
  if (!match) return null;
  const parsed = parseInt(match[1], 10);
  return Number.isNaN(parsed) ? null : parsed;
};

const resolveGithubToken = (repo: Repository, globalSettings?: GlobalSettings) => {
  if (repo.useCustomToken === false) {
    return globalSettings?.globalGithubToken || repo.githubToken || '';
  }
  return repo.githubToken || globalSettings?.globalGithubToken || '';
};

const describeGithubError = (error: unknown) => {
  const status = (error as any)?.status;
  if (status === 401) return 'GitHub token invalid or expired.';
  if (status === 403) return 'GitHub token lacks repo/issues access or is rate-limited.';
  if (status === 404) return 'Repository not found or access denied.';
  return 'Failed to reach GitHub. Check token and network.';
};

export {
  normalizeCheckedBuilds,
  normalizeTest,
  normalizeTests,
  getCheckedBuilds,
  getLatestCheckedBuild,
  normalizeRepos,
  parseBuildNumber,
  resolveGithubToken,
  describeGithubError,
};
