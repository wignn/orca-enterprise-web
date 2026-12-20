import { expect, test } from "bun:test";
import {
  cleanNewsSource,
  isPairTemplateUrl,
  isPublisherLogoUrl,
  selectTopStories,
} from "../lib/news-art";
import type { Headline } from "../lib/market";

test("isPublisherLogoUrl and isPairTemplateUrl classify PIA media URLs", () => {
  expect(
    isPublisherLogoUrl(
      "https://static2.finnhub.io/file/finnhub/logo/reuters_logo.jpeg",
    ),
  ).toBe(true);
  expect(
    isPublisherLogoUrl(
      "https://data.bloomberglp.com/company/sites/2/2019/01/logobbg-wht.png",
    ),
  ).toBe(true);
  expect(isPublisherLogoUrl("https://example.org/favicon.ico")).toBe(true);
  expect(
    isPublisherLogoUrl("https://editorial.fxsstatic.com/images/i/usd-chf-002.jpg"),
  ).toBe(false);

  expect(
    isPairTemplateUrl(
      "https://www.actionforex.com/wp-content/uploads/pair-images/eurusd.jpg",
    ),
  ).toBe(true);
  expect(
    isPairTemplateUrl(
      "https://www.actionforex.com/wp-content/uploads/2024/09/f-special.jpg",
    ),
  ).toBe(false);
});

test("cleanNewsSource strips verbose trailing feed suffixes", () => {
  expect(cleanNewsSource("Investing.com - Forex News")).toBe("Investing.com");
  expect(cleanNewsSource("FXStreet - Market News")).toBe("FXStreet");
  expect(cleanNewsSource("Reuters")).toBe("Reuters");
  expect(cleanNewsSource("")).toBe("PIA");
  expect(cleanNewsSource(null)).toBe("PIA");
});

test("selectTopStories ranks editorial images ahead of logos/templates and deduplicates titles and images", () => {
  const candidates: Headline[] = [
    {
      title: "Text only newer story",
      source: "Investing.com",
      url: "https://example.org/text",
      published_at: "2026-12-20T05:00:00Z",
    },
    {
      title: "Reuters duplicate logo 1",
      source: "Reuters",
      url: "https://example.org/r1",
      published_at: "2026-12-20T04:00:00Z",
      image: "https://static2.finnhub.io/file/finnhub/logo/reuters_logo.jpeg",
      imageFit: "contain",
    },
    {
      title: "Reuters duplicate logo 2",
      source: "Reuters",
      url: "https://example.org/r2",
      published_at: "2026-12-20T03:00:00Z",
      image: "https://static2.finnhub.io/file/finnhub/logo/reuters_logo.jpeg",
      imageFit: "contain",
    },
    {
      title: "EUR/USD Weekly Outlook",
      source: "ActionForex",
      url: "https://example.org/af1",
      published_at: "2026-12-19T13:00:00Z",
      image:
        "https://www.actionforex.com/wp-content/uploads/pair-images/eurusd.jpg",
      imageFit: "cover",
    },
    {
      title: "FXStreet older story",
      source: "FXStreet",
      url: "https://example.org/fx1",
      published_at: "2026-12-18T22:00:00Z",
      image: "https://editorial.fxsstatic.com/images/i/discover-81.png",
      imageFit: "cover",
    },
    {
      title: "FXStreet newest story",
      source: "FXStreet",
      url: "https://example.org/fx2",
      published_at: "2026-12-18T23:30:00Z",
      image: "https://editorial.fxsstatic.com/images/i/usd-chf-002.jpg",
      imageFit: "cover",
    },
    {
      title: "fxstreet newest story",
      source: "FXStreet",
      url: "https://example.org/fx2-dup",
      published_at: "2026-12-18T23:35:00Z",
      image: "https://editorial.fxsstatic.com/images/i/usd-chf-002.jpg",
      imageFit: "cover",
    },
  ];

  const picked = selectTopStories(candidates, 6);
  expect(picked.map((x) => x.url)).toEqual([
    "https://example.org/fx2",
    "https://example.org/fx1",
    "https://example.org/r1",
    "https://example.org/af1",
    "https://example.org/r2",
    "https://example.org/text",
  ]);
});
