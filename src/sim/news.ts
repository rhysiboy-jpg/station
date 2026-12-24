// The campaign's news. Every item is added here, so that the list is trimmed
// to its newest items the same way wherever something happens.
import type { NewsItem } from "./campaign";
import { CAMPAIGN_ECONOMY } from "./content";
import type { Station } from "./station";

/** A news item: `change` is the public interest it moved, and `full` what a rise would have moved, when high interest shrank it. */
export const newsItem = (tick: number, text: string, change = 0, full?: number): NewsItem => ({ tick, text, change, ...(full !== undefined ? { full } : {}) });

/** The news with these items added, trimmed to what's kept. */
export const addNews = (news: NewsItem[], ...items: NewsItem[]): NewsItem[] => (items.length === 0 ? news : [...news, ...items].slice(-CAMPAIGN_ECONOMY.newsKept));

/** The news with these texts added at a tick, each moving no public interest. */
export const addTexts = (news: NewsItem[], tick: number, ...texts: string[]): NewsItem[] => addNews(news, ...texts.map((text) => newsItem(tick, text)));

/** The station with these texts in its news now; the sandbox has none. */
export const withNews = (station: Station, ...texts: string[]): Station =>
  station.campaign && texts.length > 0 ? { ...station, campaign: { ...station.campaign, news: addTexts(station.campaign.news, station.tick, ...texts) } } : station;
