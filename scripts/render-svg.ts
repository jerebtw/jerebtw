import { icons, type IconName } from "./icons";

export type ContributionDay = {
  date: string;
  contributionCount: number;
  weekday: number;
};

export type ActivityStats = {
  totalCommitContributions: number;
  totalIssueContributions: number;
  totalPullRequestContributions: number;
  totalPullRequestReviewContributions: number;
};

export type FeaturedRepository = {
  name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
};

export type Metrics = {
  username: string;
  name: string;
  /** Data URI, because GitHub blocks external images inside SVGs. */
  avatar: string;
  memberSince: string;
  contributedTo: number;
  /** The last twelve months, oldest day first. */
  days: ContributionDay[];
  totalContributions: number;
  /** Lifetime totals. */
  activity: ActivityStats;
  /** Bytes per language, largest first. */
  languages: Array<[string, number]>;
  repositories: {
    total: number;
    stars: number;
    forks: number;
    mitLicensed: number;
    sizeKb: number;
    releases: number;
  };
  community: {
    followers: number;
    following: number;
    organizations: number | null;
    starred: number | null;
  };
  /** Public repositories only: names and descriptions end up in the image. */
  featured: FeaturedRepository[];
  updatedAt: Date;
};

/** A block of the page, drawn from its own top left corner. */
type Section = { height: number; body: string };

const WIDTH = 480;
const MARGIN = 16;
const GAP = 12;
const PADDING = 16;
const CARD_WIDTH = WIDTH - 2 * MARGIN;
const INNER_WIDTH = CARD_WIDTH - 2 * PADDING;
/** Rendered pixels per SVG unit. */
const SCALE = 4 / 3;
const TOP_LANGUAGES = 7;
const RECENT_DAYS = 14;

// Language colors are ordered so that neighbours stay distinguishable with
// color vision deficiencies. Keep the order when changing them.
const style = `
    svg {
      --page: #f6f8fa; --card: #ffffff; --border: #d1d9e0;
      --text: #1f2328; --muted: #59636e;
      --level-0: #ebedf0; --level-1: #9be9a8; --level-2: #40c463; --level-3: #30a14e; --level-4: #216e39;
      --bar: #30a14e; --bar-top: #40c463; --aurora: .22; --shine: .55;
      --lang-0: #257de0; --lang-1: #f47230; --lang-2: #00b894; --lang-3: #f2a600;
      --lang-4: #ee7fac; --lang-5: #008a17; --lang-6: #6a4ce2; --lang-other: #8c959f;
    }
    @media (prefers-color-scheme: dark) {
      svg {
        --page: #0d1117; --card: #161b22; --border: #30363d;
        --text: #f0f6fc; --muted: #9198a1;
        --level-0: #262c36; --level-1: #0e4429; --level-2: #006d32; --level-3: #26a641; --level-4: #39d353;
        --bar: #26a641; --bar-top: #39d353; --aurora: .3; --shine: .35;
        --lang-0: #338ced; --lang-1: #e76624; --lang-2: #00a888; --lang-3: #d28e05;
        --lang-4: #e24d8b; --lang-5: #0aac23; --lang-6: #9887ef; --lang-other: #6e7681;
      }
    }
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; fill: var(--text); }
    .page { fill: var(--page); stroke: var(--border); }
    .card { fill: var(--card); stroke: var(--border); }
    .icon { fill: var(--muted); }
    .name { font-size: 22px; font-weight: 600; }
    .hero { font-size: 26px; font-weight: 600; }
    .value { font-size: 20px; font-weight: 600; }
    .heading { font-size: 13px; font-weight: 600; }
    .label { font-size: 11px; }
    .strong { font-size: 11px; font-weight: 600; }
    .small { font-size: 10px; }
    .muted { fill: var(--muted); }
    .end { text-anchor: end; }
    .middle { text-anchor: middle; }
    .bar { fill: url(#bar-fill); }
    .aurora { opacity: var(--aurora); }
    .shine, .halo { opacity: 0; }
    /* Every animation starts from or returns to the static look, so nothing is lost without them. */
    @media (prefers-reduced-motion: no-preference) {
      .section { animation: enter .7s cubic-bezier(.2, .7, .3, 1) var(--start) backwards; }
      .week { animation: fade .5s ease-out calc(var(--start) + var(--delay)) backwards; }
      .bar { transform-box: fill-box; transform-origin: bottom; animation: rise .8s cubic-bezier(.3, 1.4, .5, 1) calc(var(--start) + var(--delay)) backwards; }
      .share { transform-box: fill-box; transform-origin: left; animation: extend 1s ease-out calc(var(--start) + .2s) backwards; }
      .line { stroke-dasharray: 1; animation: draw 2s ease-in-out calc(var(--start) + .2s) backwards; }
      .area { animation: fade 1s ease-out calc(var(--start) + 1.4s) backwards; }
      .glow { transform-box: fill-box; transform-origin: center; animation: twinkle 4s ease-in-out var(--delay) infinite; }
      .halo { transform-box: fill-box; transform-origin: center; animation: ping 2.4s ease-out 2s infinite; }
      .shine { opacity: var(--shine); animation: sweep 6s ease-in-out 2s infinite backwards; }
      .ring { transform-origin: 32px 32px; animation: spin 8s linear infinite; }
      .flame { transform-box: fill-box; transform-origin: bottom; animation: flicker 1.6s ease-in-out infinite; }
      .drift { animation: drift 14s ease-in-out infinite alternate; }
      .drift.back { animation-direction: alternate-reverse; animation-duration: 18s; }
    }
    @keyframes enter { from { opacity: 0; transform: translateY(14px); } }
    @keyframes fade { from { opacity: 0; } }
    @keyframes rise { from { transform: scaleY(0); } }
    @keyframes extend { from { transform: scaleX(0); } }
    @keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
    @keyframes twinkle { 80% { transform: scale(1); } 90% { transform: scale(.6); } }
    @keyframes ping { from { opacity: .6; transform: scale(1); } 70%, to { opacity: 0; transform: scale(3); } }
    @keyframes sweep { from { transform: translateX(-90px); } 45%, to { transform: translateX(${INNER_WIDTH}px); } }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes flicker { 30% { transform: scale(.94, 1.1); } 60% { transform: scale(1.04, .94); } }
    @keyframes drift { from { transform: translate(-30px, -6px); } to { transform: translate(40px, 14px); } }
  `;

function escapeXml(value: unknown) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function compact(value: number | null) {
  if (value === null) return "—";
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function plural(count: number, noun: string) {
  return `${count.toLocaleString("en")} ${noun}${count === 1 ? "" : "s"}`;
}

function fileSize(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) {
    const megabytes = bytes / 1024 ** 2;
    return `${megabytes.toFixed(megabytes < 100 ? 1 : 0)} MB`;
  }
  return `${Math.round(bytes / 1024)} kB`;
}

function formatDate(date: string | Date, options: Intl.DateTimeFormatOptions) {
  return new Date(date).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

function text(x: number, y: number, className: string, content: unknown) {
  return `<text x="${round(x)}" y="${round(y)}" class="${className}">${escapeXml(content)}</text>`;
}

function icon(name: IconName, x: number, y: number, size = 14) {
  return `<path class="icon" transform="translate(${round(x)} ${round(y)}) scale(${size / 16})" d="${icons[name]}"/>`;
}

/** A card whose body is drawn from the top left corner of its padding box. */
function card(contentHeight: number, body: string): Section {
  const height = contentHeight + 2 * PADDING;
  return {
    height,
    body: `<rect class="card" width="${CARD_WIDTH}" height="${height}" rx="10"/>
<g transform="translate(${PADDING} ${PADDING})">
${body}
</g>`,
  };
}

function cardHeader(title: string, note: string) {
  return `${text(0, 11, "heading", title)}
${text(INNER_WIDTH, 11, "small muted end", note)}`;
}

/** A bar with a rounded top that grows out of the baseline. */
function column(center: number, baseline: number, width: number, height: number, delay: number) {
  if (!height) return "";
  const radius = Math.min(4, height);
  return `<path class="bar" style="--delay:${delay}ms" d="M${round(center - width / 2)} ${baseline}v${round(radius - height)}q0 ${-radius} ${radius} ${-radius}h${width - 2 * radius}q${radius} 0 ${radius} ${radius}v${round(height - radius)}z"/>`;
}

function sumContributions(days: ContributionDay[]) {
  return days.reduce((sum, day) => sum + day.contributionCount, 0);
}

function streaks(days: ContributionDay[]) {
  let best = 0;
  let run = 0;
  let previousRun = 0;
  for (const day of days) {
    previousRun = run;
    run = day.contributionCount > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  // Today does not break the streak while it has no contributions yet.
  return { current: run || previousRun, best };
}

function header(metrics: Metrics): Section {
  const years = Math.floor(
    (metrics.updatedAt.getTime() - new Date(metrics.memberSince).getTime()) / 31_557_600_000,
  );
  return {
    height: 64,
    body: `<clipPath id="avatar"><circle cx="32" cy="32" r="28"/></clipPath>
<image x="4" y="4" width="56" height="56" href="${metrics.avatar}" clip-path="url(#avatar)" preserveAspectRatio="xMidYMid slice"/>
<circle class="ring" cx="32" cy="32" r="30.5" fill="none" stroke="url(#ring)" stroke-width="2"/>
${text(76, 30, "name", metrics.name)}
${text(76, 49, "label muted", `@${metrics.username} · ${plural(years, "year")} on GitHub`)}
${text(CARD_WIDTH - 4, 32, "hero end", metrics.totalContributions.toLocaleString("en"))}
${text(CARD_WIDTH - 4, 49, "label muted end", "contributions in 12 months")}`,
  };
}

function activitySection({ activity }: Metrics): Section {
  const items: Array<[IconName, number, string]> = [
    ["git-commit", activity.totalCommitContributions, "Commits"],
    ["git-pull-request", activity.totalPullRequestContributions, "Pull requests"],
    ["issue-opened", activity.totalIssueContributions, "Issues"],
    ["code-review", activity.totalPullRequestReviewContributions, "Reviews"],
  ];
  const column = INNER_WIDTH / items.length;
  return card(66, `${cardHeader("Activity", "All time")}
${items.map(([name, value, label], index) => `${text(index * column, 45, "value", compact(value))}
${icon(name, index * column, 54, 12)}
${text(index * column + 17, 64, "label muted", label)}`).join("\n")}`);
}

/** Splits active days into quartiles, so that a single busy day cannot wash out the rest. */
function contributionLevels(days: ContributionDay[]) {
  const counts = days
    .map((day) => day.contributionCount)
    .filter((count) => count > 0)
    .sort((left, right) => left - right);
  const limits = [0.25, 0.5, 0.75].map((share) => counts[Math.floor(counts.length * share)] ?? 0);
  return (count: number) => (count === 0 ? 0 : 1 + limits.filter((limit) => count >= limit).length);
}

function calendarSection({ days }: Metrics): Section {
  const weeks: ContributionDay[][] = [];
  for (const day of days) {
    if (day.weekday === 0 || !weeks.length) weeks.push([]);
    weeks[weeks.length - 1].push(day);
  }

  const left = 26;
  const top = 38;
  const gap = 1.6;
  const pitch = (INNER_WIDTH - left + gap) / weeks.length;
  const cell = round(pitch - gap);
  const levelOf = contributionLevels(days);

  // The busiest days shimmer, each with its own offset so they do not blink in unison.
  const glow = (day: ContributionDay) => levelOf(day.contributionCount) === 4
    ? ` class="glow" style="--delay:${1500 + (Number(day.date.slice(8)) * 7 + day.weekday * 5) % 40 * 100}ms"`
    : "";

  const cells = weeks.map((week, index) => `<g class="week" style="--delay:${index * 14}ms">${
    week.map((day) => `<rect${glow(day)} x="${round(left + index * pitch)}" y="${round(top + day.weekday * pitch)}" width="${cell}" height="${cell}" rx="1.5" fill="var(--level-${levelOf(day.contributionCount)})"><title>${day.date}: ${plural(day.contributionCount, "contribution")}</title></rect>`).join("")
  }</g>`);

  // Label a month at its first full week, leaving out labels that would run off the edge.
  const months = weeks.flatMap((week, index) => {
    const startsMonth = week[0].weekday === 0 && Number(week[0].date.slice(8)) <= 7;
    if (!startsMonth || index > weeks.length - 3) return [];
    return text(left + index * pitch, top - 6, "small muted", formatDate(week[0].date, { month: "short" }));
  });
  const weekdays = ([[1, "Mon"], [3, "Wed"], [5, "Fri"]] as const).map(([weekday, label]) =>
    text(0, top + weekday * pitch + cell / 2 + 3.5, "small muted", label));

  const footer = top + 7 * pitch + 17;
  const { current, best } = streaks(days);
  const legendX = INNER_WIDTH - 27 - 5 * 10;
  const legend = [0, 1, 2, 3, 4].map((level) =>
    `<rect x="${legendX + level * 10}" y="${round(footer - 8)}" width="8" height="8" rx="1.5" fill="var(--level-${level})"/>`);

  return card(Math.ceil(footer) + 2, `${cardHeader("Contributions", "Last 12 months, private included")}
${months.join("\n")}
${weekdays.join("\n")}
${cells.join("\n")}
<g class="flame">${icon("flame", 0, footer - 10, 12)}</g>
<text x="17" y="${round(footer)}" class="label muted">Current streak <tspan class="strong" fill="var(--text)">${plural(current, "day")}</tspan></text>
${icon("trophy", 150, footer - 10, 12)}
<text x="167" y="${round(footer)}" class="label muted">Best streak <tspan class="strong" fill="var(--text)">${plural(best, "day")}</tspan></text>
${text(legendX - 5, footer, "small muted end", "Less")}
${legend.join("")}
${text(INNER_WIDTH, footer, "small muted end", "More")}`);
}

function recentSection(metrics: Metrics): Section {
  const days = metrics.days.slice(-RECENT_DAYS);
  const total = sumContributions(days);
  const active = days.filter((day) => day.contributionCount > 0).length;
  const peak = Math.max(1, ...days.map((day) => day.contributionCount));

  const plotHeight = 64;
  const baseline = 36 + plotHeight;
  const slot = INNER_WIDTH / RECENT_DAYS;
  const barWidth = 18;

  const bars = days.map((day, index) => {
    const center = (index + 0.5) * slot;
    const height = day.contributionCount && Math.max(2, (day.contributionCount / peak) * plotHeight);
    return `${column(center, baseline, barWidth, height, index * 40)}
${text(center, baseline - height - 5, `small middle${height ? "" : " muted"}`, compact(day.contributionCount))}
${text(center, baseline + 14, "small muted middle", formatDate(day.date, { weekday: "short" }))}
${text(center, baseline + 26, "small muted middle", Number(day.date.slice(8)))}`;
  });

  return card(baseline + 28, `${cardHeader(
    `Last ${RECENT_DAYS} days`,
    `${plural(total, "contribution")} on ${plural(active, "active day")}`,
  )}
<path d="M0 ${baseline + 0.5}H${INNER_WIDTH}" stroke="var(--border)"/>
${bars.join("\n")}`);
}

/** Contributions per seven days, counted back from today so that every point is a full week. */
function trendSection({ days }: Metrics): Section {
  const weeks: Array<{ end: string; count: number }> = [];
  for (let end = days.length; end >= 7; end -= 7) {
    const week = days.slice(end - 7, end);
    weeks.unshift({ end: week[6].date, count: sumContributions(week) });
  }
  if (weeks.length < 2) return card(34, cardHeader("Weekly trend", "Not enough data yet"));

  const top = 40;
  const plotHeight = 56;
  const baseline = top + plotHeight;
  const right = INNER_WIDTH - 5;
  const peak = weeks.reduce((best, week) => (week.count > best.count ? week : best));
  const points = weeks.map((week, index) => ({
    ...week,
    x: round((index / (weeks.length - 1)) * right),
    y: round(baseline - (week.count / Math.max(1, peak.count)) * plotHeight),
  }));
  const line = points.map(({ x, y }, index) => `${index ? "L" : "M"}${x} ${y}`).join("");
  const last = points[points.length - 1];
  const peakPoint = points.find((point) => point.end === peak.end) ?? last;
  // Keep the label inside the card when the peak sits near an edge.
  const anchor = peakPoint.x > right - 50 ? " end" : peakPoint.x < 50 ? "" : " middle";

  const months = points.flatMap((point, index) => {
    const month = point.end.slice(0, 7);
    if (!index || month === points[index - 1].end.slice(0, 7) || point.x > right - 18) return [];
    return text(point.x, baseline + 15, "small muted", formatDate(point.end, { month: "short" }));
  });

  return card(baseline + 17, `${cardHeader("Weekly trend", `${plural(Math.round(sumContributions(days) / (days.length / 7)), "contribution")} per week on average`)}
<path d="M0 ${baseline + 0.5}H${INNER_WIDTH}" stroke="var(--border)"/>
<path class="area" d="${line}V${baseline}H0Z" fill="url(#area-fill)"/>
<path class="line" pathLength="1" d="${line}" fill="none" stroke="var(--bar)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
<circle class="halo" cx="${last.x}" cy="${last.y}" r="4" fill="var(--bar)"/>
<circle cx="${last.x}" cy="${last.y}" r="4" fill="var(--bar)" stroke="var(--card)" stroke-width="2"/>
${peak.count ? text(peakPoint.x, peakPoint.y - 7, `strong${anchor}`, `Peak ${peak.count.toLocaleString("en")}`) : ""}
${months.join("\n")}`);
}

function highlightSection({ days }: Metrics): Section {
  const total = sumContributions(days);
  const activeDays = days.filter((day) => day.contributionCount > 0).length;
  const bestDay = days.reduce<ContributionDay | null>(
    (best, day) => (day.contributionCount > (best?.contributionCount ?? 0) ? day : best), null);
  const months = new Map<string, number>();
  const weekdays = Array.from({ length: 7 }, () => 0);
  for (const day of days) {
    const month = day.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + day.contributionCount);
    weekdays[day.weekday] += day.contributionCount;
  }
  const [bestMonth, bestMonthCount] = [...months].reduce<[string, number]>(
    (best, entry) => (entry[1] > best[1] ? entry : best), ["", 0]);

  const divider = 212;
  const rows: Array<[IconName, string, string]> = [
    ["trophy", bestDay ? `Best day, ${formatDate(bestDay.date, { month: "short", day: "numeric" })}` : "Best day",
      compact(bestDay?.contributionCount ?? null)],
    ["graph", bestMonth ? `Best month, ${formatDate(`${bestMonth}-01`, { month: "short", year: "numeric" })}` : "Best month",
      compact(bestMonth ? bestMonthCount : null)],
    ["calendar", "Active days", `${activeDays} of ${days.length}`],
    ["pulse", "Per active day", activeDays ? (total / activeDays).toFixed(1) : "—"],
  ];
  const list = rows.map(([name, label, value], index) => {
    const y = 37 + index * 20;
    return `${icon(name, 0, y - 10, 12)}
${text(18, y, "label muted", label)}
${text(divider - 16, y, "strong end", value)}`;
  });

  const left = divider + 16;
  const slot = (INNER_WIDTH - left) / 7;
  const baseline = 85;
  const peak = Math.max(1, ...weekdays);
  // Monday first.
  const bars = [1, 2, 3, 4, 5, 6, 0].map((weekday, index) => {
    const center = left + (index + 0.5) * slot;
    const count = weekdays[weekday];
    const height = count && Math.max(2, (count / peak) * 46);
    return `${column(center, baseline, 14, height, index * 60)}
${text(center, baseline - height - 5, "small middle", compact(count))}
${text(center, baseline + 14, "small muted middle", ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday])}`;
  });

  return card(100, `${text(0, 11, "heading", "Highlights")}
${text(left, 11, "heading", "By weekday")}
<path d="M${divider} 0V100" stroke="var(--border)"/>
<path d="M${left} ${baseline + 0.5}H${INNER_WIDTH}" stroke="var(--border)"/>
${list.join("\n")}
${bars.join("\n")}`);
}

/** Breaks text into at most two lines and shortens what does not fit. */
function wrap(content: string, length: number) {
  const lines = [""];
  for (const word of content.trim().split(/\s+/)) {
    const line = lines[lines.length - 1];
    if (!line) lines[lines.length - 1] = word;
    else if (line.length + word.length < length) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  if (lines.length > 2) lines[1] += "…";
  return lines.slice(0, 2).map((line) => shorten(line, length));
}

function shorten(content: string, length: number) {
  const characters = [...content];
  return characters.length > length ? `${characters.slice(0, length - 1).join("")}…` : content;
}

function featuredSection({ featured, languages }: Metrics): Section | null {
  if (!featured.length) return null;
  const columnGap = 32;
  const columnWidth = (INNER_WIDTH - columnGap) / 2;
  const rowHeight = 76;
  const items = featured.map((repository, index) => {
    const row = Math.floor(index / 2);
    const x = (index % 2) * (columnWidth + columnGap);
    const y = 28 + row * rowHeight;
    const rank = languages.findIndex(([name]) => name === repository.language);
    const color = rank >= 0 && rank < TOP_LANGUAGES ? `var(--lang-${rank})` : "var(--lang-other)";
    const description = wrap(repository.description || "No description", 34)
      .map((line, lineIndex) => text(0, 26 + lineIndex * 13, "small muted", line));
    return `<g transform="translate(${x} ${y})">
${icon("repo", 0, 0, 12)}
${text(18, 10, "strong", shorten(repository.name, 26))}
${description.join("\n")}
${repository.language ? `<circle cx="4" cy="52.5" r="4" fill="${color}"/>
${text(13, 56, "small", shorten(repository.language, 16))}` : ""}
${icon("star", columnWidth - 82, 47, 11)}
${text(columnWidth - 67, 56, "small", compact(repository.stars))}
${icon("repo-forked", columnWidth - 36, 47, 11)}
${text(columnWidth, 56, "small end", compact(repository.forks))}
</g>`;
  });
  const rows = Math.ceil(featured.length / 2);
  return card(28 + rows * rowHeight - 18, `${cardHeader("Featured repositories", "Public, by stars")}
${items.join("\n")}`);
}

function languageSection({ languages }: Metrics): Section {
  const total = languages.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (!total) {
    return card(34, `${cardHeader("Languages", "")}
${text(0, 32, "label muted", "No language data available")}`);
  }

  const entries = languages.slice(0, TOP_LANGUAGES).map(([name, bytes], index) => ({
    name, bytes, color: `var(--lang-${index})`,
  }));
  const rest = languages.slice(TOP_LANGUAGES);
  if (rest.length) {
    entries.push({
      name: `${rest.length} more`,
      bytes: rest.reduce((sum, [, bytes]) => sum + bytes, 0),
      color: "var(--lang-other)",
    });
  }

  const gap = 2;
  const available = INNER_WIDTH - gap * (entries.length - 1);
  let x = 0;
  const segments = entries.map(({ bytes, color }) => {
    const width = (bytes / total) * available;
    const segment = `<rect x="${round(x)}" y="24" width="${round(width)}" height="10" fill="${color}"/>`;
    x += width + gap;
    return segment;
  });

  const rows = Math.ceil(entries.length / 2);
  const columnGap = 28;
  const columnWidth = (INNER_WIDTH - columnGap) / 2;
  const legend = entries.map(({ name, bytes, color }, index) => {
    const left = Math.floor(index / rows) * (columnWidth + columnGap);
    const y = 57 + (index % rows) * 19;
    return `<circle cx="${left + 4}" cy="${y - 4}" r="4" fill="${color}"/>
${text(left + 15, y, "label", name)}
${text(left + columnWidth - 44, y, "small muted end", fileSize(bytes))}
${text(left + columnWidth, y, "strong end", `${((bytes / total) * 100).toFixed(1)}%`)}`;
  });

  return card(57 + (rows - 1) * 19 + 3, `${cardHeader("Languages", "Without ShaderLab, HLSL and HTML")}
<clipPath id="languages"><rect y="24" width="${INNER_WIDTH}" height="10" rx="5"/></clipPath>
<g clip-path="url(#languages)"><g class="share">${segments.join("")}</g><rect class="shine" y="24" width="90" height="10" fill="url(#shine)"/></g>
${legend.join("\n")}`);
}

function repositorySection({ repositories, community, languages, contributedTo }: Metrics): Section {
  const columns: Array<Array<[IconName, string, string]>> = [
    [
      ["repo", "Owned", compact(repositories.total)],
      ["git-merge", "Contributed to", compact(contributedTo)],
      ["star", "Stars", compact(repositories.stars)],
      ["repo-forked", "Forks", compact(repositories.forks)],
    ],
    [
      ["tag", "Releases", compact(repositories.releases)],
      ["law", "MIT licensed", compact(repositories.mitLicensed)],
      ["code", "Languages", compact(languages.length)],
      ["database", "Size", fileSize(repositories.sizeKb * 1024)],
    ],
    [
      ["people", "Followers", compact(community.followers)],
      ["person-add", "Following", compact(community.following)],
      ["organization", "Organizations", compact(community.organizations)],
      ["star", "Starred", compact(community.starred)],
    ],
  ];
  const columnGap = 24;
  const columnWidth = (INNER_WIDTH - columnGap * (columns.length - 1)) / columns.length;
  const items = columns.flatMap((column, columnIndex) => column.map(([name, label, value], row) => {
    const left = columnIndex * (columnWidth + columnGap);
    const y = 37 + row * 20;
    return `${icon(name, left, y - 10, 12)}
${text(left + 18, y, "label muted", label)}
${text(left + columnWidth, y, "strong end", value)}`;
  }));
  const communityX = 2 * (columnWidth + columnGap);
  const height = 37 + 3 * 20 + 3;
  return card(height, `${text(0, 11, "heading", "Repositories")}
${text(communityX, 11, "heading", "Community")}
<path d="M${round(communityX - columnGap / 2)} 0V${height}" stroke="var(--border)"/>
${items.join("\n")}`);
}

function definitions(height: number) {
  const stop = (offset: number, color: string, opacity = 1) =>
    `<stop offset="${offset}" style="stop-color:${color};stop-opacity:${opacity}"/>`;
  return `<defs>
<clipPath id="page"><rect x="1" y="1" width="${WIDTH - 2}" height="${height - 2}" rx="13.5"/></clipPath>
<radialGradient id="aurora-a">${stop(0, "var(--bar-top)")}${stop(1, "var(--bar-top)", 0)}</radialGradient>
<radialGradient id="aurora-b">${stop(0, "var(--lang-0)")}${stop(1, "var(--lang-0)", 0)}</radialGradient>
<linearGradient id="ring" x2="1" y2="1">${stop(0, "var(--bar-top)")}${stop(0.5, "var(--lang-0)")}${stop(1, "var(--lang-6)")}</linearGradient>
<linearGradient id="bar-fill" x2="0" y2="1">${stop(0, "var(--bar-top)")}${stop(1, "var(--bar)")}</linearGradient>
<linearGradient id="area-fill" x2="0" y2="1">${stop(0, "var(--bar)", 0.35)}${stop(1, "var(--bar)", 0.02)}</linearGradient>
<linearGradient id="shine">${stop(0, "#fff", 0)}${stop(0.5, "#fff")}${stop(1, "#fff", 0)}</linearGradient>
</defs>`;
}

export function renderSvg(metrics: Metrics) {
  const sections = [
    header(metrics),
    activitySection(metrics),
    calendarSection(metrics),
    trendSection(metrics),
    recentSection(metrics),
    highlightSection(metrics),
    languageSection(metrics),
    featuredSection(metrics),
    repositorySection(metrics),
  ].filter((section) => section !== null);

  let y = MARGIN;
  const body = sections.map((section, index) => {
    const group = `<g transform="translate(${MARGIN} ${y})"><g class="section" style="--start:${index * 110}ms">\n${section.body}\n</g></g>`;
    y += section.height + GAP;
    return group;
  });
  const height = y + 18;
  const updated = formatDate(metrics.updatedAt, { day: "numeric", month: "short", year: "numeric" });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH * SCALE}" height="${Math.round(height * SCALE)}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-labelledby="title description">
<title id="title">${escapeXml(metrics.name)} — GitHub metrics</title>
<desc id="description">GitHub activity, contribution calendar, recent days, languages, repositories and community</desc>
<style>${style}</style>
${definitions(height)}
<rect class="page" x=".5" y=".5" width="${WIDTH - 1}" height="${height - 1}" rx="14"/>
<g clip-path="url(#page)"><g class="aurora">
<ellipse class="drift" cx="90" cy="20" rx="210" ry="110" fill="url(#aurora-a)"/>
<ellipse class="drift back" cx="380" cy="10" rx="220" ry="120" fill="url(#aurora-b)"/>
</g></g>
${body.join("\n")}
${text(WIDTH / 2, height - 14, "small muted middle", `Updated ${updated}`)}
</svg>
`;
}
