export interface Env {
  RSS_STATE: KVNamespace;
  DISCORD_PUBLIC_KEY: string;
  DISCORD_BOT_TOKEN: string;
  MAX_POSTS_PER_FEED?: string;
}

export interface FeedMeta {
  id: string;
  channelId: string;
  url: string;
  title: string;
  addedAt: string;
  lastCheckedAt?: string;
  lastPublishedAt?: string;
  etag?: string;
  lastModified?: string;
  recentGuids?: string[];
}

export interface FeedEntry {
  guid?: string;
  title: string;
  link: string;
  publishedAt?: string;
  description?: string;
}

export interface DiscordInteraction {
  id: string;
  type: number;
  token: string;
  application_id: string;
  channel_id?: string;
  guild_id?: string;
  member?: {
    roles?: string[];
    user?: {
      id: string;
      username: string;
    };
  };
  data?: {
    name?: string;
    options?: Array<{
      name: string;
      value: string;
    }>;
  };
}

export interface DiscordInteractionResponse {
  type: number;
  data?: {
    content?: string;
    embeds?: Array<any>;
    flags?: number;
  };
}