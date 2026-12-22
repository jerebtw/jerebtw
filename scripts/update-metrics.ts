import { Buffer } from "node:buffer";
import { renderSvg, type ActivityStats, type ContributionDay } from "./render-svg";

type Repository = {
  name: string;
  full_name: string;
  owner: { login: string };
  description: string | null;
  private: boolean;
  archived: boolean;
  pushed_at: string;
  fork: boolean;
  stargazers_count: number;
  forks_count: number;
  size: number;
  license: { spdx_id: string } | null;
  language: string | null;
  languages_url: string;
};

type Contributions = ActivityStats & {
  repositoriesContributedTo: { totalCount: number };
  contributionCalendar: {
    totalContributions: number;
    weeks: Array<{ contributionDays: ContributionDay[] }>;
  };
};

type Profile = {
  name: string | null;
  avatar_url: string;
  created_at: string;
  followers: number;
  following: number;
};

const username = "jerebtw";
const apiHeaders = new Headers({
  Accept: "application/vnd.github+json",
  "User-Agent": "jerebtw-metrics",
});

if (!process.env.GITHUB_TOKEN) {
  throw new Error("GITHUB_TOKEN is required to include private repository metrics");
}
apiHeaders.set("Authorization", `Bearer ${process.env.GITHUB_TOKEN}`);

async function getCommunityCounts() {
  const [organizations, starred] = await Promise.all([
    getCollectionCount(`/users/${username}/orgs?per_page=1`),
    getCollectionCount(`/users/${username}/starred?per_page=1`),
  ]);
  return { organizations, starred };
}

async function getAvatar(avatarUrl: string) {
  // The avatar is embedded as base64, so request it at display size (2x) instead of 460px.
  const url = new URL(avatarUrl);
  url.searchParams.set("s", "160");
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`GitHub avatar ${response.status}: ${await response.text()}`);
  }
  const contentType = response.headers.get("content-type")?.split(";")[0];
  if (!contentType?.startsWith("image/")) {
    throw new Error(`Unexpected GitHub avatar content type: ${contentType || "missing"}`);
  }
  const encoded = Buffer.from(await response.arrayBuffer()).toString("base64");
  return `data:${contentType};base64,${encoded}`;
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
      `/user/repos?per_page=100&page=${page}&affiliation=owner&sort=updated`,
    );
    repositories.push(...items.filter(
      (repository) => repository.owner.login.toLowerCase() === username,
    ));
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
  return languages;
}

async function getContributions(): Promise<Contributions> {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 365);

  const result = await github<{
    data?: {
      user: {
        repositoriesContributedTo: { totalCount: number };
        contributionsCollection: Omit<Contributions, "repositoriesContributedTo">;
      };
    };
    errors?: Array<{ message: string }>;
  }>("/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          repositoriesContributedTo(first: 1, includeUserRepositories: true) { totalCount }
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

  return {
    ...result.data.user.contributionsCollection,
    repositoriesContributedTo: result.data.user.repositoriesContributedTo,
  };
}

async function getLifetimeActivity(createdAt: string): Promise<ActivityStats> {
  const firstDay = new Date(createdAt);
  const now = new Date();
  const ranges: Array<{ from: string; to: string }> = [];

  while (firstDay < now) {
    const endOfYear = new Date(Date.UTC(
      firstDay.getUTCFullYear(),
      11,
      31,
      23,
      59,
      59,
    ));
    const end = endOfYear < now ? endOfYear : now;
    ranges.push({ from: firstDay.toISOString(), to: end.toISOString() });
    firstDay.setUTCFullYear(firstDay.getUTCFullYear() + 1, 0, 1);
    firstDay.setUTCHours(0, 0, 0, 0);
  }

  const results = await Promise.all(ranges.map(({ from, to }) =>
    github<{
      data?: { user: { contributionsCollection: ActivityStats } };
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
            }
          }
        }`,
        variables: { login: username, from, to },
      }),
    }),
  ));

  const totals: ActivityStats = {
    totalCommitContributions: 0,
    totalIssueContributions: 0,
    totalPullRequestContributions: 0,
    totalPullRequestReviewContributions: 0,
  };
  for (const result of results) {
    if (result.errors?.length) {
      throw new Error(`GitHub GraphQL: ${result.errors.map((e) => e.message).join("; ")}`);
    }
    if (!result.data) {
      throw new Error("GitHub GraphQL returned no lifetime activity data");
    }
    for (const key of Object.keys(totals) as Array<keyof ActivityStats>) {
      totals[key] += result.data.user.contributionsCollection[key];
    }
  }
  return totals;
}

/** Only public repositories, because their names are published in the image. */
function getFeatured(repositories: Repository[]) {
  return repositories
    .filter((repo) => !repo.private && !repo.fork && !repo.archived && repo.name !== username)
    .sort((left, right) =>
      right.stargazers_count - left.stargazers_count || right.pushed_at.localeCompare(left.pushed_at))
    .slice(0, 4)
    .map((repo) => ({
      name: repo.name,
      description: repo.description,
      language: repo.language,
      stars: repo.stargazers_count,
      forks: repo.forks_count,
    }));
}

async function getReleaseCount(repositories: Repository[]) {
  const counts = await Promise.all(
    repositories.map((repository) =>
      getCollectionCount(`/repos/${repository.full_name}/releases?per_page=1`),
    ),
  );
  return counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
}

async function main() {
  const viewer = await github<{ login: string }>("/user");
  if (viewer.login.toLowerCase() !== username) {
    throw new Error(`GITHUB_TOKEN belongs to ${viewer.login}, not ${username}`);
  }

  const profile = await github<Profile>(`/users/${username}`);
  const [repositories, contributions, community, activity] = await Promise.all([
    getRepositories(),
    getContributions(),
    getCommunityCounts(),
    getLifetimeActivity(profile.created_at),
  ]);
  const [languages, avatar, releases] = await Promise.all([
    getLanguages(repositories),
    getAvatar(profile.avatar_url),
    getReleaseCount(repositories),
  ]);
  const svg = renderSvg({
    username,
    avatar,
    memberSince: profile.created_at,
    name: profile.name || username,
    contributedTo: contributions.repositoriesContributedTo.totalCount,
    days: contributions.contributionCalendar.weeks.flatMap((week) => week.contributionDays),
    totalContributions: contributions.contributionCalendar.totalContributions,
    activity,
    languages,
    repositories: {
      total: repositories.length,
      stars: repositories.reduce((sum, repo) => sum + repo.stargazers_count, 0),
      forks: repositories.reduce((sum, repo) => sum + repo.forks_count, 0),
      mitLicensed: repositories.filter((repo) => repo.license?.spdx_id === "MIT").length,
      sizeKb: repositories.reduce((sum, repo) => sum + repo.size, 0),
      releases,
    },
    community: {
      followers: profile.followers,
      following: profile.following,
      ...community,
    },
    featured: getFeatured(repositories),
    updatedAt: new Date(),
  });
  await Bun.write("github-metrics.svg", svg);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
