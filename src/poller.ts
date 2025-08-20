import type { Env, FeedMeta, FeedEntry } from './types';
import { sendChannelMessage } from './discord';
import { getAllFeedIds, getFeedMeta, saveFeedMeta, createTitleIndex } from './kv';
import { parseFeed, getEntryId, sortEntriesByDate } from './rss';
import { getISOString, retryWithBackoff, truncateText } from './util';

export async function runPollingAllFeeds(env: Env): Promise<void> {
  const feedIds = await getAllFeedIds(env);
  console.log(`Starting polling for ${feedIds.length} feeds`);

  for (const feedId of feedIds) {
    try {
      await pollSingleFeed(env, feedId);
    } catch (error) {
      console.error(`Error polling feed ${feedId}:`, error);
    }
  }

  console.log('Polling completed');
}

async function pollSingleFeed(env: Env, feedId: string): Promise<void> {
  const meta = await getFeedMeta(env, feedId);
  if (!meta) {
    console.error(`Feed meta not found for ${feedId}`);
    return;
  }

  try {
    const response = await fetchFeedWithCache(meta.url, meta.etag, meta.lastModified);
    
    meta.lastCheckedAt = getISOString();

    if (response.status === 304) {
      await saveFeedMeta(env, meta);
      return;
    }

    if (!response.ok) {
      console.error(`Failed to fetch feed ${feedId}: ${response.status}`);
      await saveFeedMeta(env, meta);
      return;
    }

    const content = await response.text();
    const { title, entries } = await parseFeed(content);

    if (meta.title === meta.url && title) {
      meta.title = title;
      await createTitleIndex(env, meta.channelId, title, feedId);
    }

    const newEntries = await filterNewEntries(entries, meta.recentGuids || []);
    
    if (newEntries.length > 0) {
      const maxPosts = parseInt(env.MAX_POSTS_PER_FEED || '5', 10);
      const sortedNewEntries = sortEntriesByDate(newEntries);
      const entriesToPost = sortedNewEntries.slice(0, maxPosts);

      for (const entry of entriesToPost) {
        await postEntryToDiscord(env, meta, entry);
        const entryId = await getEntryId(entry);
        if (!meta.recentGuids) {
          meta.recentGuids = [];
        }
        meta.recentGuids.push(entryId);
      }

      if (meta.recentGuids && meta.recentGuids.length > 50) {
        meta.recentGuids = meta.recentGuids.slice(-50);
      }

      const latestEntry = sortedNewEntries[sortedNewEntries.length - 1];
      if (latestEntry.publishedAt) {
        meta.lastPublishedAt = latestEntry.publishedAt;
      }
    }

    meta.etag = response.headers.get('etag') || undefined;
    meta.lastModified = response.headers.get('last-modified') || undefined;

    await saveFeedMeta(env, meta);
  } catch (error) {
    console.error(`Error processing feed ${feedId}:`, error);
    meta.lastCheckedAt = getISOString();
    await saveFeedMeta(env, meta);
  }
}

async function fetchFeedWithCache(
  url: string,
  etag?: string,
  lastModified?: string
): Promise<Response> {
  const headers: HeadersInit = {};
  
  if (etag) {
    headers['If-None-Match'] = etag;
  }
  
  if (lastModified) {
    headers['If-Modified-Since'] = lastModified;
  }

  return await retryWithBackoff(async () => {
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(30000),
    });

    if (response.status >= 500) {
      throw new Error(`Server error: ${response.status}`);
    }

    return response;
  });
}

async function filterNewEntries(
  entries: FeedEntry[],
  recentGuids: string[]
): Promise<FeedEntry[]> {
  const newEntries: FeedEntry[] = [];
  
  for (const entry of entries) {
    const entryId = await getEntryId(entry);
    if (!recentGuids.includes(entryId)) {
      newEntries.push(entry);
    }
  }
  
  return newEntries;
}

async function postEntryToDiscord(
  env: Env,
  meta: FeedMeta,
  entry: FeedEntry
): Promise<void> {
  const feedTitle = truncateText(meta.title, 100);
  const entryTitle = truncateText(entry.title, 500);
  const entryLink = entry.link;

  const content = `${feedTitle}\n${entryTitle}\n${entryLink}`;
  
  const maxLength = 2000;
  const truncatedContent = truncateText(content, maxLength);

  const success = await sendChannelMessage(
    meta.channelId,
    truncatedContent,
    env.DISCORD_BOT_TOKEN
  );

  if (!success) {
    console.error(`Failed to post entry to Discord for feed ${meta.id}`);
  }
}