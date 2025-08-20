import type { Env, FeedMeta } from './types';
import { sha1, normalizeTitle } from './util';

export async function getAllFeedIds(env: Env): Promise<string[]> {
  const feedsList = await env.RSS_STATE.get('feeds:list', 'json');
  return (feedsList as string[] | null) || [];
}

export async function getChannelFeedIds(env: Env, channelId: string): Promise<string[]> {
  const channelFeeds = await env.RSS_STATE.get(`channel:${channelId}:feeds`, 'json');
  return (channelFeeds as string[] | null) || [];
}

export async function getFeedMeta(env: Env, feedId: string): Promise<FeedMeta | null> {
  const meta = await env.RSS_STATE.get(`feed:${feedId}:meta`, 'json');
  return meta as FeedMeta | null;
}

export async function saveFeedMeta(env: Env, meta: FeedMeta): Promise<void> {
  await env.RSS_STATE.put(`feed:${meta.id}:meta`, JSON.stringify(meta));
}

export async function addFeedToLists(env: Env, feedId: string, channelId: string): Promise<void> {
  const allFeeds = await getAllFeedIds(env);
  if (!allFeeds.includes(feedId)) {
    allFeeds.push(feedId);
    await env.RSS_STATE.put('feeds:list', JSON.stringify(allFeeds));
  }

  const channelFeeds = await getChannelFeedIds(env, channelId);
  if (!channelFeeds.includes(feedId)) {
    channelFeeds.push(feedId);
    await env.RSS_STATE.put(`channel:${channelId}:feeds`, JSON.stringify(channelFeeds));
  }
}

export async function removeFeedFromLists(env: Env, feedId: string, channelId: string): Promise<void> {
  const allFeeds = await getAllFeedIds(env);
  const filteredAllFeeds = allFeeds.filter(id => id !== feedId);
  if (filteredAllFeeds.length !== allFeeds.length) {
    await env.RSS_STATE.put('feeds:list', JSON.stringify(filteredAllFeeds));
  }

  const channelFeeds = await getChannelFeedIds(env, channelId);
  const filteredChannelFeeds = channelFeeds.filter(id => id !== feedId);
  if (filteredChannelFeeds.length !== channelFeeds.length) {
    await env.RSS_STATE.put(`channel:${channelId}:feeds`, JSON.stringify(filteredChannelFeeds));
  }
}

export async function createUrlIndex(env: Env, channelId: string, url: string, feedId: string): Promise<void> {
  const urlHash = await sha1(url);
  await env.RSS_STATE.put(`idx:channel:${channelId}:url:${urlHash}`, feedId);
}

export async function createTitleIndex(env: Env, channelId: string, title: string, feedId: string): Promise<void> {
  const normalizedTitle = normalizeTitle(title);
  if (normalizedTitle) {
    await env.RSS_STATE.put(`idx:channel:${channelId}:title:${normalizedTitle}`, feedId);
  }
}

export async function deleteUrlIndex(env: Env, channelId: string, url: string): Promise<void> {
  const urlHash = await sha1(url);
  await env.RSS_STATE.delete(`idx:channel:${channelId}:url:${urlHash}`);
}

export async function deleteTitleIndex(env: Env, channelId: string, title: string): Promise<void> {
  const normalizedTitle = normalizeTitle(title);
  if (normalizedTitle) {
    await env.RSS_STATE.delete(`idx:channel:${channelId}:title:${normalizedTitle}`);
  }
}

export async function findFeedByUrl(env: Env, channelId: string, url: string): Promise<string | null> {
  const urlHash = await sha1(url);
  return await env.RSS_STATE.get(`idx:channel:${channelId}:url:${urlHash}`, 'text');
}

export async function findFeedByTitle(env: Env, channelId: string, title: string): Promise<string | null> {
  const normalizedTitle = normalizeTitle(title);
  if (!normalizedTitle) return null;
  return await env.RSS_STATE.get(`idx:channel:${channelId}:title:${normalizedTitle}`, 'text');
}

export async function findFeedById(env: Env, channelId: string, feedId: string): Promise<FeedMeta | null> {
  const channelFeeds = await getChannelFeedIds(env, channelId);
  if (!channelFeeds.includes(feedId)) {
    return null;
  }
  return await getFeedMeta(env, feedId);
}

export async function deleteFeedCompletely(env: Env, feedId: string, meta: FeedMeta): Promise<void> {
  await removeFeedFromLists(env, feedId, meta.channelId);
  await deleteUrlIndex(env, meta.channelId, meta.url);
  await deleteTitleIndex(env, meta.channelId, meta.title);
  await env.RSS_STATE.delete(`feed:${feedId}:meta`);
}

export async function getAllChannelFeeds(env: Env, channelId: string): Promise<FeedMeta[]> {
  const feedIds = await getChannelFeedIds(env, channelId);
  const feeds: FeedMeta[] = [];
  
  for (const feedId of feedIds) {
    const meta = await getFeedMeta(env, feedId);
    if (meta) {
      feeds.push(meta);
    }
  }
  
  return feeds;
}