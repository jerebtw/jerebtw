const username = "jerebtw";
const token = process.env.GITHUB_TOKEN;
const headers: Record<string, string> = {
  Accept: "application/vnd.github+json",
  "User-Agent": "jerebtw-metrics",
};

if (token) {
  headers.Authorization = `Bearer ${token}`;
}

async function github(path: string, options: RequestInit = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: { ...headers, ...options.headers },
  });

  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  }

  return response.json();
}

async function getRepositories() {
  const repositories: Array<{
    fork: boolean;
    stargazers_count: number;
    forks_count: number;
    language: string | null;
  }> = [];
  for (let page = 1; page <= 10; page += 1) {
    const items = await github(
      `/users/${username}/repos?per_page=100&page=${page}&sort=updated`,
    );
    repositories.push(...items);
    if (items.length < 100) break;
  }
  return repositories.filter((repository) => !repository.fork);
}

function escapeXml(value: unknown) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function createSvg(
  profile: { name: string | null; followers: number },
  repositories: Array<{
    stargazers_count: number;
    forks_count: number;
    language: string | null;
  }>,
) {
  const stars = repositories.reduce(
    (total, repository) => total + repository.stargazers_count,
    0,
  );
  const forks = repositories.reduce(
    (total, repository) => total + repository.forks_count,
    0,
  );
  const languageCounts = new Map();

  for (const repository of repositories) {
    if (!repository.language) continue;
    languageCounts.set(
      repository.language,
      (languageCounts.get(repository.language) || 0) + 1,
    );
  }

  const languages = [...languageCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 5);
  const largestLanguageCount = languages[0]?.[1] || 1;

  const languageRows = languages
    .map(([language, count], index) => {
      const y = 72 + index * 28;
      const width = Math.round((count / largestLanguageCount) * 210);
      return `
  <text x="430" y="${y}" fill="#c9d1d9" font-size="14">${escapeXml(language)}</text>
  <rect x="560" y="${y - 12}" width="210" height="14" rx="7" fill="#21262d"/>
  <rect x="560" y="${y - 12}" width="${width}" height="14" rx="7" fill="#58a6ff"/>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="220" viewBox="0 0 800 220" role="img" aria-labelledby="title desc">
  <title id="title">${escapeXml(profile.name || username)}'s GitHub metrics</title>
  <desc id="desc">GitHub repositories, stars, forks and top languages</desc>
  <rect width="800" height="220" rx="12" fill="#0d1117" stroke="#30363d"/>
  <text x="28" y="42" fill="#f0f6fc" font-size="22" font-weight="700">${escapeXml(profile.name || username)}</text>
  <text x="28" y="66" fill="#8b949e" font-size="14">@${escapeXml(username)}</text>
  <g fill="#c9d1d9" font-size="16">
    <text x="28" y="112"><tspan font-size="24" font-weight="700" fill="#58a6ff">${repositories.length}</tspan> repositories</text>
    <text x="28" y="150"><tspan font-size="24" font-weight="700" fill="#58a6ff">${stars}</tspan> stars</text>
    <text x="220" y="112"><tspan font-size="24" font-weight="700" fill="#58a6ff">${forks}</tspan> forks</text>
    <text x="220" y="150"><tspan font-size="24" font-weight="700" fill="#58a6ff">${profile.followers}</tspan> followers</text>
  </g>
  <text x="430" y="42" fill="#f0f6fc" font-size="18" font-weight="700">Top languages</text>
${languageRows.trim()}
  <text x="430" y="204" fill="#8b949e" font-size="12">Updated ${new Date().toISOString().slice(0, 10)}</text>
</svg>
`;
}

async function main() {
  const [profile, repositories] = await Promise.all([
    github(`/users/${username}`),
    getRepositories(),
  ]);
  await Bun.write("github-metrics.svg", createSvg(profile, repositories));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
