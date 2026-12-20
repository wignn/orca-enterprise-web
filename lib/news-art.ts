import type { Headline } from "./market";

const PUBLISHER_LOGO_PATTERNS = [
  /\/logo\//i,
  /reuters[_-]?logo/i,
  /logobbg/i,
  /finnhub\/logo/i,
  /default[_-]?logo/i,
  /favicon/i,
];

const PAIR_TEMPLATE_PATTERN = /\/pair-images\//i;

export function isPublisherLogoUrl(url: string): boolean {
  return PUBLISHER_LOGO_PATTERNS.some((re) => re.test(url));
}

export function isPairTemplateUrl(url: string): boolean {
  return PAIR_TEMPLATE_PATTERN.test(url);
}

export function cleanNewsSource(raw: unknown): string {
  if (typeof raw !== "string") return "PIA";
  const cleaned = raw
    .trim()
    .replace(/\s*-\s*(?:Forex|Stock|Crypto|Market|Financial)\s+News$/i, "")
    .trim();
  return cleaned || "PIA";
}

function visualTier(item: Headline): number {
  if (!item.image) return 2;
  if (isPublisherLogoUrl(item.image) || isPairTemplateUrl(item.image)) {
    return 1;
  }
  return 0;
}

function publishedMs(item: Headline): number {
  if (!item.published_at) return 0;
  const ms = Date.parse(item.published_at);
  return Number.isFinite(ms) ? ms : 0;
}

export function selectTopStories(
  candidates: Headline[],
  limit = 12,
): Headline[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const unique: Headline[] = [];

  for (const item of candidates) {
    const titleKey = item.title.trim().toLowerCase();
    if (!titleKey || seenTitles.has(titleKey)) continue;
    const urlKey = item.url.trim();
    if (urlKey && seenUrls.has(urlKey)) continue;
    seenTitles.add(titleKey);
    if (urlKey) seenUrls.add(urlKey);
    unique.push(item);
  }

  unique.sort((a, b) => {
    const tierDiff = visualTier(a) - visualTier(b);
    if (tierDiff !== 0) return tierDiff;
    return publishedMs(b) - publishedMs(a);
  });

  const picked: Headline[] = [];
  const usedImages = new Set<string>();
  const leftovers: Headline[] = [];

  for (const item of unique) {
    if (picked.length >= limit) break;
    if (item.image) {
      if (!usedImages.has(item.image)) {
        usedImages.add(item.image);
        picked.push(item);
      } else {
        leftovers.push(item);
      }
    } else {
      leftovers.push(item);
    }
  }

  for (const item of leftovers) {
    if (picked.length >= limit) break;
    picked.push(item);
  }

  return picked;
}
