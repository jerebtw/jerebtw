type Repository = {
  name: string;
  full_name: string;
  fork: boolean;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  size: number;
  license: { spdx_id: string } | null;
  language: string | null;
  languages_url: string;
};

type ContributionDay = {
  date: string;
  contributionCount: number;
  weekday: number;
};

type Contributions = {
  totalCommitContributions: number;
  totalIssueContributions: number;
  totalPullRequestContributions: number;
  totalPullRequestReviewContributions: number;
  contributionCalendar: {
    totalContributions: number;
    weeks: Array<{ contributionDays: ContributionDay[] }>;
  };
};

type Profile = {
  name: string | null;
  created_at: string;
  followers: number;
  following: number;
  public_repos: number;
};

const username = "jerebtw";
const apiHeaders = new Headers({
  Accept: "application/vnd.github+json",
  "User-Agent": "jerebtw-metrics",
});

if (process.env.GITHUB_TOKEN) {
  apiHeaders.set("Authorization", `Bearer ${process.env.GITHUB_TOKEN}`);
}

async function getCommunityCounts() {
  const [organizations, starred, watching] = await Promise.all([
    getCollectionCount(`/users/${username}/orgs?per_page=1`),
    getCollectionCount(`/users/${username}/starred?per_page=1`),
    getCollectionCount(`/users/${username}/subscriptions?per_page=1`),
  ]);
  return { organizations, starred, watching };
}

async function github<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(apiHeaders);
  new Headers(options.headers).forEach((value, key) => headers.set(key, value));
  const url = path.startsWith("https://") ? path : `https://api.github.com${path}`;
  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  }

  return response.json() as Promise<T>;
}

async function getRepositories(): Promise<Repository[]> {
  const repositories: Repository[] = [];

  for (let page = 1; page <= 10; page += 1) {
    const items = await github<Repository[]>(
      `/users/${username}/repos?per_page=100&page=${page}&type=owner&sort=updated`,
    );
    repositories.push(...items);
    if (items.length < 100) break;
  }

  return repositories;
}

async function getCollectionCount(path: string): Promise<number | null> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: apiHeaders,
  });
  if (response.status === 204) return null;
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  }

  const lastPage = response.headers
    .get("Link")
    ?.match(/[?&]page=(\d+)>;\s*rel="last"/)?.[1];
  if (lastPage) return Number(lastPage);
  return (await response.json() as unknown[]).length;
}

async function getLanguages(repositories: Repository[]) {
  const totals = new Map<string, number>();
  const results = await Promise.all(
    repositories.map((repository) =>
      github<Record<string, number>>(repository.languages_url),
    ),
  );

  for (const languages of results) {
    for (const [language, bytes] of Object.entries(languages)) {
      totals.set(language, (totals.get(language) || 0) + bytes);
    }
  }

  const ignored = new Set(["ShaderLab", "HLSL", "HTML"]);
  const languages = [...totals.entries()]
    .filter(([language]) => !ignored.has(language))
    .sort((left, right) => right[1] - left[1]);
  return { all: languages, top: languages.slice(0, 8) };
}

async function getContributions(): Promise<Contributions> {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 365);

  const result = await github<{
    data?: { user: { contributionsCollection: Contributions } };
    errors?: Array<{ message: string }>;
  }>("/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            totalCommitContributions
            totalIssueContributions
            totalPullRequestContributions
            totalPullRequestReviewContributions
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays { date contributionCount weekday }
              }
            }
          }
        }
      }`,
      variables: {
        login: username,
        from: from.toISOString(),
        to: to.toISOString(),
      },
    }),
  });

  if (result.errors?.length) {
    throw new Error(`GitHub GraphQL: ${result.errors.map((e) => e.message).join("; ")}`);
  }
  if (!result.data) {
    throw new Error("GitHub GraphQL returned no contribution data");
  }

  return result.data.user.contributionsCollection;
}

function escapeXml(value: unknown) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function compact(value: number) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function displayCount(value: number | null) {
  return value === null ? "N/A" : compact(value);
}

function card(x: number, y: number, width: number, height: number, title: string, body: string) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="#161b22" stroke="#30363d"/>
  <text x="${x + 14}" y="${y + 22}" class="heading">${escapeXml(title)}</text>
  ${body}`;
}

function metric(x: number, y: number, value: string | number, label: string) {
  return `<text x="${x}" y="${y}" class="value">${escapeXml(value)}</text>
  <text x="${x}" y="${y + 16}" class="label">${escapeXml(label)}</text>`;
}

function streaks(days: ContributionDay[]) {
  const sorted = [...days].sort((a, b) => b.date.localeCompare(a.date));
  const currentDays = sorted[0]?.contributionCount === 0 ? sorted.slice(1) : sorted;
  let current = 0;
  for (const day of currentDays) {
    if (day.contributionCount === 0) break;
    current += 1;
  }

  let best = 0;
  let run = 0;

  for (const day of [...sorted].reverse()) {
    if (day.contributionCount > 0) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }

  return { current, best };
}

async function createSvg(
  profile: Profile,
  repositories: Repository[],
  contributions: Contributions,
  languageData: { all: Array<[string, number]>; top: Array<[string, number]> },
  community: {
    organizations: number | null;
    starred: number | null;
    watching: number | null;
  },
) {
  const days = contributions.contributionCalendar.weeks.flatMap(
    (week) => week.contributionDays,
  );
  const recentDays = days.slice(-14);
  const activeDays = recentDays.filter((day) => day.contributionCount > 0).length;
  const recentTotal = recentDays.reduce((sum, day) => sum + day.contributionCount, 0);
  const peak = Math.max(0, ...recentDays.map((day) => day.contributionCount));
  const currentYearStreak = streaks(days);
  const repositoryStars = repositories.reduce((sum, repo) => sum + repo.stargazers_count, 0);
  const repositoryForks = repositories.reduce((sum, repo) => sum + repo.forks_count, 0);
  const totalLanguageBytes = languageData.all.reduce((sum, [, bytes]) => sum + bytes, 0);
  const languageColors = ["#58a6ff", "#3fb950", "#d2a8ff", "#f0883e", "#f778ba", "#79c0ff", "#a5d6ff", "#8b949e"];
  const languageRows = languageData.top
    .map(([language, bytes], index) => {
      const y = 430 + index * 15;
      const percentage = totalLanguageBytes ? (bytes / totalLanguageBytes) * 100 : 0;
      const width = Math.max(1, Math.round((percentage / 100) * 245));
      const size = bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${(bytes / 1024).toFixed(1)} kB`;
      return `<text x="28" y="${y}" class="label">${escapeXml(language)}</text>
  <rect x="124" y="${y - 9}" width="245" height="7" rx="3.5" fill="#21262d"/>
  <rect x="124" y="${y - 9}" width="${width}" height="7" rx="3.5" fill="${languageColors[index]}"/>
  <text x="382" y="${y}" class="muted">${size}</text>
  <text x="452" y="${y}" class="muted" text-anchor="end">${percentage.toFixed(1)}%</text>`;
    })
    .join("\n  ");

  const daySquares = contributions.contributionCalendar.weeks
    .slice(-53)
    .map((week, weekIndex) =>
      week.contributionDays
        .map((day) => {
          const x = 70 + weekIndex * 7;
          const y = 742 + day.weekday * 9;
          const level = day.contributionCount === 0 ? 0
            : day.contributionCount < 3 ? 1
            : day.contributionCount < 6 ? 2
            : day.contributionCount < 10 ? 3 : 4;
          const colors = ["#21262d", "#0e4429", "#006d32", "#26a641", "#39d353"];
          return `<rect x="${x}" y="${y}" width="5.2" height="5.2" rx="1" fill="${colors[level]}"><title>${day.date}: ${day.contributionCount} contributions</title></rect>`;
        })
        .join(""),
    )
    .join("\n  ");

  const habitBars = recentDays
    .map((day, index) => {
      const x = 26 + index * 30;
      const barHeight = peak ? Math.max(3, (day.contributionCount / peak) * 34) : 3;
      const label = day.date.slice(5);
      return `<rect x="${x}" y="${626 - barHeight}" width="12" height="${barHeight}" rx="3" fill="#58a6ff"><title>${day.date}: ${day.contributionCount}</title></rect>
  <text x="${x + 6}" y="638" class="tiny" text-anchor="middle">${label}</text>`;
    })
    .join("\n  ");

  const memberYears = Math.max(
    0,
    Math.floor((Date.now() - new Date(profile.created_at).getTime()) / 31_557_600_000),
  );
  const name = profile.name || username;

  const releases = await Promise.all(
    repositories.map(async (repository) => {
      return getCollectionCount(
        `/repos/${repository.full_name}/releases?per_page=1`,
      );
    }),
  );
  const releaseCount = releases.reduce((sum, count) => sum + (count ?? 0), 0);
  const mitRepositories = repositories.filter(
    (repository) => repository.license?.spdx_id === "MIT",
  ).length;
  const repositorySize = repositories.reduce((sum, repository) => sum + repository.size, 0);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="912" viewBox="0 0 480 912" role="img" aria-labelledby="title description">
  <title id="title">${escapeXml(name)} — GitHub metrics</title>
  <desc id="description">GitHub activity, community, repository, language, habits and contribution calendar metrics</desc>
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .title { fill: #f0f6fc; font-size: 19px; font-weight: 650; }
    .subheading { fill: #8b949e; font-size: 11px; }
    .heading { fill: #c9d1d9; font-size: 12px; font-weight: 600; }
    .value { fill: #f0f6fc; font-size: 17px; font-weight: 650; }
    .label { fill: #c9d1d9; font-size: 10px; }
    .muted { fill: #8b949e; font-size: 9px; }
    .tiny { fill: #8b949e; font-size: 7px; }
  </style>
  <rect width="480" height="870" rx="10" fill="#0d1117" stroke="#30363d"/>
  <circle cx="34" cy="38" r="20" fill="#1f6feb"/>
  <text x="34" y="44" text-anchor="middle" fill="#fff" font-size="18" font-weight="700">${escapeXml(name.slice(0, 1).toUpperCase())}</text>
  <text x="64" y="34" class="title">${escapeXml(name)}</text>
  <text x="64" y="52" class="subheading">@${username} · Joined GitHub ${memberYears} years ago</text>
  <text x="64" y="69" class="subheading">${profile.followers} followers · ${profile.public_repos} public repositories</text>

  ${card(16, 86, 220, 142, "Activity · last 12 months", `
    ${metric(30, 138, compact(contributions.totalCommitContributions), "Commits")}
    ${metric(128, 138, compact(contributions.totalPullRequestContributions), "Pull requests")}
    ${metric(30, 180, compact(contributions.totalIssueContributions), "Issues")}
    ${metric(128, 180, compact(contributions.totalPullRequestReviewContributions), "Reviews")}`)}
  ${card(244, 86, 220, 142, "Community", `
    ${metric(258, 138, compact(profile.following), "Following")}
    ${metric(356, 138, compact(profile.followers), "Followers")}
    ${metric(258, 180, displayCount(community.organizations), "Organizations")}
    ${metric(356, 180, displayCount(community.starred), "Starred repos")}
    ${metric(258, 210, displayCount(community.watching), "Watching repos")}
    ${metric(356, 210, compact(contributions.contributionCalendar.totalContributions), "Contributions")}`)}

  ${card(16, 238, 448, 124, "Repositories", `
    ${metric(30, 286, compact(profile.public_repos), "Repositories")}
    ${metric(136, 286, compact(repositoryStars), "Stargazers")}
    ${metric(242, 286, compact(repositoryForks), "Forkers")}
    ${metric(348, 286, compact(repositories.reduce((sum, repo) => sum + repo.watchers_count, 0)), "Watchers")}
    ${metric(30, 328, compact(mitRepositories), "MIT licenses")}
    ${metric(136, 328, compact(releaseCount), "Releases")}
    ${metric(242, 328, `${Math.round(repositorySize / 1024)} MB`, "Repository size")}
    ${metric(348, 328, compact(languageData.all.length), "Languages")}`)}

  ${card(16, 372, 448, 174, "Most used languages", `
    <text x="28" y="408" class="muted">Repository language totals · excluding ShaderLab, HLSL and HTML</text>
    ${languageRows || '<text x="28" y="430" class="label">No language data available</text>'}`)}

  ${card(16, 556, 448, 132, "Recent coding habits", `
    <text x="28" y="594" class="subheading">Last 14 days · ${recentTotal} contributions · active on ${activeDays} days · peak day ${peak}</text>
    ${habitBars}`)}

  ${card(16, 698, 448, 130, "Contributions calendar", `
    <text x="28" y="729" class="subheading">Last 12 months · ${compact(contributions.contributionCalendar.totalContributions)} contributions</text>
    <text x="28" y="756" class="tiny">Sun</text>
    <text x="28" y="774" class="tiny">Tue</text>
    <text x="28" y="792" class="tiny">Thu</text>
    <text x="28" y="810" class="tiny">Sat</text>
    ${daySquares}`)}

  ${card(16, 838, 448, 56, "Commit streaks · last 12 months", `
    ${metric(30, 871, `${currentYearStreak.current} days`, "Current streak")}
    ${metric(180, 871, `${currentYearStreak.best} days`, "Best streak")}
    <text x="448" y="881" class="muted" text-anchor="end">Updated ${new Date().toISOString().slice(0, 10)}</text>`)}
</svg>
`;
}

async function main() {
  const [profile, repositories, contributions, community] = await Promise.all([
    github<Profile>(`/users/${username}`),
    getRepositories(),
    getContributions(),
    getCommunityCounts(),
  ]);
  const languages = await getLanguages(repositories);
  const svg = await createSvg(profile, repositories, contributions, languages, community);
  await Bun.write("github-metrics.svg", svg.replace(/^[ \t]+$/gm, ""));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
