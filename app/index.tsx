import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, FlatList, Linking, Platform, Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import Icon from '@/lib/icons/LucideIcon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '@/theming/ThemeProvider';

type Story = { id: number; title: string; summary: string; fullText?: string; feedFullText?: string; source: string; category: string; time: string; publishedAt?: number; url: string; read: boolean; saved: boolean; color: string; };
type Feed = { title: string; url: string; category: string; enabled: boolean };
const demoTime = Date.now();
const initialStories: Story[] = [
  { id: 1, title: 'The quiet craft of building software that lasts', summary: 'A thoughtful case for slower tools, smaller teams, and the kind of work that compounds over time.', source: 'The Pragmatic Engineer', category: 'Technology', time: '12 min ago', publishedAt: demoTime - 12 * 60000, url: 'https://newsletter.pragmaticengineer.com/', read: false, saved: false, color: '#6B6CEB' },
  { id: 2, title: 'Why cities are rediscovering the corner store', summary: 'From Seoul to Copenhagen, neighborhood retail is finding new life in walkable streets.', source: 'The New York Times', category: 'Culture', time: '38 min ago', publishedAt: demoTime - 38 * 60000, url: 'https://www.nytimes.com/', read: false, saved: true, color: '#222222' },
  { id: 3, title: 'A field guide to the new personal web', summary: 'Independent publishers are building calmer corners of the internet, one feed at a time.', source: 'Dense Discovery', category: 'Design', time: '1 hr ago', publishedAt: demoTime - 60 * 60000, url: 'https://www.densediscovery.com/', read: false, saved: false, color: '#E78A4D' },
  { id: 4, title: 'The little library that changed a whole block', summary: 'One bookshelf, a hand-painted sign, and an unexpectedly generous community.', source: 'The Guardian', category: 'Culture', time: '2 hrs ago', publishedAt: demoTime - 120 * 60000, url: 'https://www.theguardian.com/', read: true, saved: false, color: '#4A8B75' },
  { id: 5, title: 'Designing for the spaces between notifications', summary: 'What we learn when we make room for attention instead of trying to capture it.', source: 'A List Apart', category: 'Design', time: '3 hrs ago', publishedAt: demoTime - 180 * 60000, url: 'https://alistapart.com/', read: false, saved: false, color: '#C85E79' },
];
const sourceUrl = 'https://sabas.pages.dev/all.opml';
const storeKey = 'folio-reader-v1';
function unescapeXml(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/<[^>]*>/g, '').trim();
}
function parseOpml(xml: string): Feed[] {
  const feeds: Feed[] = [];
  const stack: string[] = [];
  const tagPattern = /<outline\b([^>]*?)\/?\s*>|<\/outline>/gi;
  for (const match of xml.matchAll(tagPattern)) {
    if (match[0].startsWith('</')) { stack.pop(); continue; }
    const attrs: Record<string, string> = {};
    for (const attr of match[1].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)) attrs[attr[1].toLowerCase()] = unescapeXml(attr[2]);
    const title = attrs.title || attrs.text || 'Untitled feed';
    const url = attrs.xmlurl || attrs.url;
    if (url) feeds.push({ title, url, category: attrs.category || stack.join(' / ') || 'Uncategorized', enabled: true });
    else if (!match[0].endsWith('/>')) stack.push(title);
  }
  return feeds;
}
function parseFeed(xml: string, feed: Feed, baseId: number, includeFullText = false): Story[] {
  const entries = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].slice(0, 12);
  return entries.map((entry, index) => {
    const block = entry[2];
    const pick = (name: string) => block.match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i'))?.[1] || '';
    const link = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i)?.[1] || pick('link');
    const title = unescapeXml(pick('title')) || 'Untitled story';
    const feedFullText = unescapeXml(pick('content:encoded') || pick('content'));
    const summary = unescapeXml(pick('description') || pick('summary') || feedFullText).slice(0, 420);
    const date = new Date(unescapeXml(pick('pubDate') || pick('published') || pick('updated')));
    const time = Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return { id: baseId + index, title, summary, feedFullText: includeFullText && feedFullText.length >= 80 ? feedFullText.slice(0, 50000) : undefined, source: feed.title, category: feed.category, time, publishedAt: Number.isNaN(date.getTime()) ? baseId : date.getTime(), url: unescapeXml(link) || feed.url, read: false, saved: false, color: '#5968C7' };
  }).filter((story) => story.title !== 'Untitled story');
}
function uniqueStoryIds(stories: Story[]): Story[] {
  const used = new Set<number>();
  return stories.map((story) => {
    let id = story.id;
    while (used.has(id)) id += 1;
    used.add(id);
    return id === story.id ? story : { ...story, id };
  });
}
function extractArticleText(html: string): string {
  const preferred = html.match(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] || html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
  return preferred
    .replace(/<(script|style|noscript|svg|nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?\s*>|<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;|&#34;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function Action({ icon, label, onPress, active = false }: { icon: 'Bookmark' | 'Share2' | 'ExternalLink' | 'Copy' | 'Settings2'; label: string; onPress: () => void; active?: boolean }) {
  const { theme } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={icon === 'Bookmark' ? { selected: active } : undefined} onPress={onPress} className="h-9 w-9 items-center justify-center rounded-full bg-secondary"><Icon name={icon} size={16} color={active ? theme.colors.primary : theme.colors.mutedForeground} fill={active ? theme.colors.primary : 'none'} /></Pressable>;
}

const StoryRow = memo(function StoryRow({ story, zoom, isDemo, onOpen, onToggleSaved, onShare, onOpenUrl }: { story: Story; zoom: number; isDemo: boolean; onOpen: (story: Story) => void; onToggleSaved: (id: number) => void; onShare: (story: Story) => void; onOpenUrl: (url: string) => void }) {
  return (
    <View className="mb-3 rounded-2xl border border-border bg-card p-4 md:p-5">
      <Pressable onPress={() => onOpen(story)} className="flex-row items-start gap-3">
        <View style={{ backgroundColor: story.color }} className="mt-0.5 h-9 w-9 items-center justify-center rounded-xl"><Text className="font-bold text-white">{story.source.slice(0,1)}</Text></View>
        <View className="min-w-0 flex-1">
          <View className="mb-1 flex-row items-center gap-2"><Text className="text-xs font-semibold text-foreground">{story.source}</Text><Text className="text-xs text-muted-foreground">· {story.time}</Text>{isDemo ? <Text className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">DEMO</Text> : null}</View>
          <Text numberOfLines={2} style={{ fontSize: zoom, lineHeight: zoom * 1.3 }} className="mb-1 font-semibold text-foreground">{story.title}</Text>
          <Text numberOfLines={2} style={{ fontSize: Math.max(12, zoom - 2), lineHeight: Math.max(17, (zoom - 2) * 1.4) }} className="text-muted-foreground">{story.summary}</Text>
        </View>
      </Pressable>
      <View className="mt-3 flex-row items-center justify-between"><View className="rounded-full bg-secondary px-2.5 py-1"><Text className="text-[11px] font-medium text-muted-foreground">{story.category}</Text></View><View className="flex-row gap-1"><Action icon="Bookmark" label={story.saved ? 'Remove saved story' : 'Save story'} active={story.saved} onPress={() => onToggleSaved(story.id)}/><Action icon="Share2" label="Share story" onPress={() => onShare(story)}/><Action icon="ExternalLink" label="Open original story" onPress={() => onOpenUrl(story.url)}/></View></View>
    </View>
  );
});

const FeedRow = memo(function FeedRow({ feed, onToggle }: { feed: Feed; onToggle: (url: string) => void }) {
  return <View className="flex-row items-center justify-between border-b border-border bg-background py-3"><View className="min-w-0 flex-1 pr-3"><Text numberOfLines={1} className="font-medium text-foreground">{feed.title}</Text><Text className="mt-1 text-xs text-muted-foreground">{feed.category}</Text></View><Pressable accessibilityRole="switch" accessibilityState={{ checked: feed.enabled }} onPress={() => onToggle(feed.url)} className={`h-7 w-12 justify-center rounded-full px-1 ${feed.enabled ? 'bg-primary' : 'bg-secondary'}`}><View className={`h-5 w-5 rounded-full bg-white ${feed.enabled ? 'self-end' : 'self-start'}`} /></Pressable></View>;
});

export default function Home() {
  const { theme } = useTheme();
  const [stories, setStories] = useState(initialStories);
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [tab, setTab] = useState<'Inbox' | 'Saved' | 'Feeds'>('Inbox');
  const [category, setCategory] = useState('All stories');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Story | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [opmlUrls, setOpmlUrls] = useState([sourceUrl]);
  const [zoom, setZoom] = useState(16);
  const [retention, setRetention] = useState('7 days');
  const [downloadFullArticles, setDownloadFullArticles] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingArticleId, setDownloadingArticleId] = useState<number | null>(null);
  const [hasLiveStories, setHasLiveStories] = useState(false);
  const storageReady = useRef(false);
  const storageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(storeKey).then((value) => {
      if (!value) { storageReady.current = true; return; }
      const saved = JSON.parse(value) as { stories?: Story[]; feeds?: Feed[]; opmlUrls?: string[]; retention?: string; zoom?: number; hasLiveStories?: boolean; downloadFullArticles?: boolean };
      if (saved.stories?.length) setStories(uniqueStoryIds(saved.stories));
      if (saved.feeds?.length) setFeeds(saved.feeds);
      if (saved.opmlUrls?.length) setOpmlUrls(saved.opmlUrls)
      if (saved.retention) setRetention(saved.retention);
      if (saved.zoom) setZoom(saved.zoom);
      setDownloadFullArticles(Boolean(saved.downloadFullArticles));
      setHasLiveStories(Boolean(saved.hasLiveStories));
      storageReady.current = true;
    }).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!selected) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelected(null);
      return true;
    });
    return () => subscription.remove();
  }, [selected]);
  useEffect(() => {
    if (!storageReady.current) return;
    if (storageTimer.current) clearTimeout(storageTimer.current);
    storageTimer.current = setTimeout(() => {
      AsyncStorage.setItem(storeKey, JSON.stringify({ stories, feeds, opmlUrls, retention, zoom, hasLiveStories, downloadFullArticles })).catch(() => undefined);
      storageTimer.current = null;
    }, 250);
    return () => { if (storageTimer.current) clearTimeout(storageTimer.current); };
  }, [stories, feeds, opmlUrls, retention, zoom, hasLiveStories, downloadFullArticles]);

  const enabledSourceTitles = useMemo(() => new Set(feeds.filter((feed) => feed.enabled).map((feed) => feed.title)), [feeds]);
  const normalizedSearch = search.trim().toLowerCase();
  const visible = useMemo(() => stories.filter((story) =>
    (tab === 'Saved' ? story.saved : tab === 'Feeds' ? true : !story.read) &&
    (category === 'All stories' || story.category === category) &&
    (!hasLiveStories || enabledSourceTitles.has(story.source)) &&
    (!normalizedSearch || `${story.title} ${story.summary} ${story.source} ${story.category}`.toLowerCase().includes(normalizedSearch))
  ).sort((first, second) => (second.publishedAt ?? second.id) - (first.publishedAt ?? first.id)), [stories, tab, category, normalizedSearch, enabledSourceTitles, hasLiveStories]);

  const categoryOptions = tab === 'Feeds'
    ? ['All stories', ...new Set(feeds.map((feed) => feed.category).filter(Boolean).sort((a, b) => a.localeCompare(b)))]
    : feeds.length > 0
      ? ['All stories', ...new Set(feeds.map((feed) => feed.category).filter(Boolean).sort((a, b) => a.localeCompare(b)))]
      : ['All stories', ...new Set(initialStories.map((story) => story.category).sort((a, b) => a.localeCompare(b)))];
  const visibleFeeds = useMemo(() => feeds.filter((feed) =>
    (category === 'All stories' || feed.category === category) &&
    (!normalizedSearch || `${feed.title} ${feed.url} ${feed.category}`.toLowerCase().includes(normalizedSearch))
  ), [feeds, category, normalizedSearch]);
  const fetchFeedText = async (url: string) => {
    const endpoint = Platform.OS === 'web' ? '/feed-proxy?url=' + encodeURIComponent(url) : url;
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error('Feed request failed');
    return response.text();
  };
  const setCleanupDays = (days: number) => { setRetention(days + ' days'); const cutoff = Date.now() - days * 86400000; setStories((items) => items.filter((story) => story.saved || story.id < 1e12 || story.id >= cutoff)); };
  const toggleSaved = useCallback((id: number) => {
    setStories((items) => items.map((item) => item.id === id ? { ...item, saved: !item.saved } : item));
    setSelected((current) => current?.id === id ? { ...current, saved: !current.saved } : current);
  }, []);
  const toggleFeed = useCallback((url: string) => setFeeds((items) => items.map((item) => item.url === url ? { ...item, enabled: !item.enabled } : item)), []);
  const downloadArticle = async (story: Story) => {
    setDownloadingArticleId(story.id);
    try {
      const fullText = extractArticleText(await fetchFeedText(story.url));
      if (fullText.length < 80) throw new Error('No readable article text');
      const updated = { ...story, fullText: fullText.slice(0, 50000) };
      setStories((items) => items.map((item) => item.id === story.id ? updated : item));
      setSelected(updated);
      Alert.alert('Article saved', 'This article is now available for offline reading.');
    } catch {
      Alert.alert('Article text unavailable', 'This publisher did not provide readable article text. You can still open the original page.');
    } finally {
      setDownloadingArticleId(null);
    }
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      const collected: Feed[] = [];
      for (const url of opmlUrls.filter(Boolean)) {
        collected.push(...parseOpml(await fetchFeedText(url)));
      }
      const unique = [...new Map(collected.map((feed) => [feed.url, feed])).values()];
      if (!unique.length) throw new Error('No feed URLs were found in that OPML file.');
      const updated = unique.map((feed) => ({ ...feed, enabled: feeds.find((current) => current.url === feed.url)?.enabled ?? true }));
      setFeeds(updated);
      setCategory('All stories');
      const selectedFeeds = updated.filter((feed) => feed.enabled);
      const syncTimestamp = Date.now();
      let failedFeeds = 0;
      let savedFullArticles = 0;
      let downloaded: Story[] = [];
      for (let offset = 0; offset < selectedFeeds.length; offset += 6) {
        const batch = selectedFeeds.slice(offset, offset + 6);
        const results = await Promise.allSettled(batch.map(async (feed, index) =>
          parseFeed(await fetchFeedText(feed.url), feed, syncTimestamp + (offset + index) * 20, downloadFullArticles)
        ));
        failedFeeds += results.filter((result) => result.status === 'rejected').length;
        downloaded.push(...results.flatMap((result) => result.status === 'fulfilled' ? result.value : []));
      }
      if (downloadFullArticles) {
        const articleCandidates = [...downloaded]
          .sort((first, second) => (second.publishedAt ?? second.id) - (first.publishedAt ?? first.id))
          .slice(0, 20);
        const articleResults = await Promise.allSettled(articleCandidates.map(async (story) => {
          const fullText = story.feedFullText || extractArticleText(await fetchFeedText(story.url));
          if (fullText.length < 80) throw new Error('No readable article text');
          return { ...story, fullText: fullText.slice(0, 50000) };
        }));
        savedFullArticles = articleResults.filter((result) => result.status === 'fulfilled').length;
        const fullTextById = new Map(articleResults.flatMap((result) => result.status === 'fulfilled' ? [[result.value.id, result.value.fullText] as const] : []));
        downloaded = downloaded.map((story) => {
          const cleanStory = { ...story };
          delete cleanStory.feedFullText;
          const fullText = fullTextById.get(story.id);
          return fullText ? { ...cleanStory, fullText } : cleanStory;
        });
      }
      if (downloaded.length) { setStories(downloaded); setHasLiveStories(true); }
      const successfulFeeds = selectedFeeds.length - failedFeeds;
      Alert.alert('Feeds updated', 'Found ' + unique.length + ' feeds and downloaded ' + downloaded.length + ' stories from ' + successfulFeeds + ' of ' + selectedFeeds.length + ' enabled feeds.' + (downloadFullArticles ? '\nFull article text saved for ' + savedFullArticles + ' of ' + Math.min(downloaded.length, 20) + ' attempted. Some publishers block downloads.' : ''));
    } catch {
      Alert.alert('Could not refresh feeds', 'Check your connection and OPML URL, then try again. Your saved stories are still here.');
    } finally { setRefreshing(false); }
  };
  const copyLink = async (story: Story) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) { await navigator.clipboard.writeText(story.url); Alert.alert('Link copied', 'The article link is ready to paste.'); return; }
      await Share.share({ message: story.url });
    } catch { Alert.alert('Article link', story.url); }
  };
  const shareStory = useCallback(async (story: Story) => { try { await Share.share({ message: story.title + '\n' + story.url }); } catch { Alert.alert('Article link', story.url); } }, []);
  const openStory = useCallback((story: Story) => {
    setSelected(story);
    setStories((items) => items.map((item) => item.id === story.id ? { ...item, read: true } : item));
  }, []);
  const openUrl = useCallback(async (url: string) => { try { await Linking.openURL(url); } catch { Alert.alert('Unable to open link', url); } }, []);
  const renderListItem = useCallback(({ item }: { item: Feed | Story }) => tab === 'Feeds'
    ? <FeedRow feed={item as Feed} onToggle={toggleFeed} />
    : <StoryRow story={item as Story} zoom={zoom} isDemo={!hasLiveStories} onOpen={openStory} onToggleSaved={toggleSaved} onShare={shareStory} onOpenUrl={openUrl} />,
  [tab, zoom, hasLiveStories, toggleFeed, openStory, toggleSaved, shareStory, openUrl]);
  const keyExtractor = useCallback((item: Feed | Story) => tab === 'Feeds' ? (item as Feed).url : String((item as Story).id), [tab]);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="mx-auto w-full max-w-6xl flex-1 flex-row">
        <View className="hidden w-60 border-r border-border px-5 py-7 md:flex">
          <View className="mb-10 flex-row items-center gap-3"><View className="h-9 w-9 items-center justify-center rounded-xl bg-primary"><Icon name="BookOpen" size={19} color="white" /></View><Text className="text-xl font-bold text-foreground">folio</Text></View>
          <Text className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">YOUR READING</Text>
          {(['Inbox', 'Saved', 'Feeds'] as const).map((item) => <Pressable key={item} onPress={() => { setTab(item); setSelected(null); }} className={Platform.OS === 'android' ? undefined : `mb-1 flex-row items-center justify-between rounded-xl px-3 py-3 ${tab === item ? 'bg-secondary' : ''}`} style={Platform.OS === 'android' ? { marginBottom: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: tab === item ? theme.colors.secondary : 'transparent' } : undefined}><View className="flex-row items-center gap-3"><Icon name={item === 'Inbox' ? 'Inbox' : item === 'Saved' ? 'Bookmark' : 'Rss'} size={17} className={tab === item ? 'text-primary' : 'text-muted-foreground'} /><Text className={`font-medium ${tab === item ? 'text-foreground' : 'text-muted-foreground'}`}>{item}</Text></View>{item === 'Inbox' ? <Text className="text-xs text-muted-foreground">{stories.filter(s => !s.read).length}</Text> : null}</Pressable>)}
          <View className="mt-auto rounded-2xl border border-border bg-card p-4"><View className="mb-2 flex-row items-center gap-2"><View className="h-2 w-2 rounded-full bg-emerald-500"/><Text className="text-xs font-medium text-foreground">Ready for offline</Text></View><Text className="text-xs leading-5 text-muted-foreground">Your reading list and feed settings are stored on this device.</Text></View>
        </View>
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between border-b border-border px-5 py-4 md:px-9">
            <View><Text className="text-xs font-medium text-muted-foreground">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</Text><Text className="mt-1 text-2xl font-bold text-foreground">{selected ? 'Reading' : tab === 'Inbox' ? 'Your daily read' : tab}</Text></View>
            <View className="flex-row gap-2"><Pressable onPress={refresh} disabled={refreshing} className="h-10 flex-row items-center gap-2 rounded-full bg-primary px-4"><Icon name="RefreshCw" size={15} color="white"/><Text className="text-sm font-semibold text-primary-foreground">{refreshing ? 'Checking…' : 'Sync feeds'}</Text></Pressable><Pressable onPress={() => setShowSettings(!showSettings)} className="h-10 w-10 items-center justify-center rounded-full bg-secondary"><Icon name="Settings2" size={17} className="text-foreground"/></Pressable></View>
          </View>
          {selected ? <ScrollView className="flex-1" contentContainerStyle={{ padding: 28, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
            <Pressable onPress={() => setSelected(null)} className="mb-8 flex-row items-center gap-2 self-start"><Icon name="ArrowLeft" size={16} className="text-muted-foreground"/><Text className="text-sm text-muted-foreground">Back to stories</Text></Pressable>
            <View className="mb-5 flex-row items-center gap-2"><View style={{ backgroundColor: selected.color }} className="h-8 w-8 items-center justify-center rounded-lg"><Text className="text-xs font-bold text-white">{selected.source.slice(0,1)}</Text></View><View><Text className="text-sm font-semibold text-foreground">{selected.source}</Text><Text className="text-xs text-muted-foreground">{selected.category} · {selected.time}</Text></View></View>
            <Text style={{ fontSize: zoom, lineHeight: zoom * 1.55 }} className="mb-5 font-bold text-foreground">{selected.title}</Text>
            <Text style={{ fontSize: zoom, lineHeight: zoom * 1.7 }} className="mb-5 text-foreground">{selected.fullText || selected.summary}</Text>
            {!selected.fullText && hasLiveStories ? <View className="mb-6 rounded-xl bg-secondary p-4"><Text className="mb-3 text-sm leading-5 text-foreground">Showing the feed summary. Some publishers block offline article downloads.</Text><Pressable disabled={downloadingArticleId === selected.id} onPress={() => downloadArticle(selected)} className="self-start rounded-full bg-primary px-4 py-2.5"><Text className="text-sm font-semibold text-primary-foreground">{downloadingArticleId === selected.id ? 'Downloading…' : 'Download article text'}</Text></Pressable></View> : null}
            {!hasLiveStories ? <Text className="mb-6 text-sm leading-5 text-muted-foreground">This is demo content. Sync your feeds to read and download articles from your subscriptions.</Text> : null}
            <View className="flex-row gap-3"><Pressable onPress={() => toggleSaved(selected.id)} className="flex-row items-center gap-2 rounded-full bg-secondary px-4 py-3"><Icon name="Bookmark" size={16} className="text-foreground"/><Text className="text-sm font-medium text-foreground">{selected.saved ? 'Saved' : 'Save story'}</Text></Pressable><Pressable onPress={() => shareStory(selected)} className="flex-row items-center gap-2 rounded-full bg-secondary px-4 py-3"><Icon name="Share2" size={16} className="text-foreground"/><Text className="text-sm font-medium text-foreground">Share</Text></Pressable><Pressable onPress={() => copyLink(selected)} className="h-11 w-11 items-center justify-center rounded-full bg-secondary"><Icon name="Copy" size={16} className="text-foreground"/></Pressable><Pressable onPress={() => openUrl(selected.url)} className="flex-row items-center gap-2 rounded-full bg-primary px-4 py-3"><Text className="text-sm font-medium text-primary-foreground">Open original</Text><Icon name="ExternalLink" size={15} color="white"/></Pressable></View>
          </ScrollView> : <FlatList
            className="flex-1"
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 22, paddingBottom: 40, maxWidth: 920, width: '100%', alignSelf: 'center' }}
            data={(tab === 'Feeds' ? visibleFeeds : visible) as (Feed | Story)[]}
            keyExtractor={keyExtractor}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={7}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={<>
            {showSettings ? <View className="mb-6 rounded-2xl border border-border bg-card p-5"><View className="mb-5 flex-row items-center justify-between"><Text className="text-lg font-semibold text-foreground">Reader settings</Text><Pressable onPress={() => setShowSettings(false)}><Icon name="X" size={19} className="text-muted-foreground"/></Pressable></View>
              <View className="mb-2 flex-row items-center justify-between"><Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">OPML SUBSCRIPTIONS</Text><Pressable onPress={() => setOpmlUrls((items) => [...items, ''])} className="rounded-full bg-secondary px-3 py-2"><Text className="text-xs font-semibold text-foreground">+ Add URL</Text></Pressable></View>{opmlUrls.map((url, index) => <View key={index} className="mb-2 flex-row items-center gap-2"><TextInput value={url} onChangeText={(value) => setOpmlUrls((items) => items.map((item, itemIndex) => itemIndex === index ? value : item))} autoCapitalize="none" placeholder="https://example.com/feeds.opml" placeholderTextColor="#92929a" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground"/><Pressable accessibilityLabel="Remove OPML subscription" onPress={() => setOpmlUrls((items) => items.length > 1 ? items.filter((_, itemIndex) => itemIndex !== index) : [''])} className="h-10 w-10 items-center justify-center rounded-full bg-secondary"><Icon name="X" size={16} className="text-muted-foreground"/></Pressable></View>)}<Text className="mb-5 text-xs text-muted-foreground">The default list is ready to sync when you tap Sync feeds.</Text>
              <View className="mb-5 flex-row items-center justify-between"><View><Text className="font-medium text-foreground">Article text size</Text><Text className="text-xs text-muted-foreground">Adjust for comfortable reading</Text></View><View className="flex-row items-center gap-3"><Pressable onPress={() => setZoom(Math.max(13, zoom - 1))} className="h-8 w-8 items-center justify-center rounded-full bg-secondary"><Text className="text-foreground">A−</Text></Pressable><Text className="w-5 text-center text-sm text-foreground">{zoom}</Text><Pressable onPress={() => setZoom(Math.min(24, zoom + 1))} className="h-8 w-8 items-center justify-center rounded-full bg-secondary"><Text className="text-foreground">A+</Text></Pressable></View></View>
              <View className="mb-5 flex-row items-center justify-between"><View className="mr-4 flex-1"><Text className="font-medium text-foreground">Download full articles</Text><Text className="text-xs text-muted-foreground">At the next sync, try up to 20 recent stories for offline text</Text></View><Pressable accessibilityRole="switch" accessibilityState={{ checked: downloadFullArticles }} onPress={() => setDownloadFullArticles((value) => !value)} className={`h-7 w-12 justify-center rounded-full px-1 ${downloadFullArticles ? 'bg-primary' : 'bg-secondary'}`}><View className={`h-5 w-5 rounded-full bg-white ${downloadFullArticles ? 'self-end' : 'self-start'}`} /></Pressable></View>
              <View className="flex-row items-center justify-between"><View><Text className="font-medium text-foreground">Auto-cleanup</Text><Text className="text-xs text-muted-foreground">Remove cached stories older than</Text></View><View className="flex-row gap-1">{[3,7,30].map((days) => <Pressable key={days} onPress={() => setCleanupDays(days)} className={`rounded-full px-3 py-2 ${retention === days + ' days' ? 'bg-primary' : 'bg-secondary'}`}><Text className={`text-xs ${retention === days + ' days' ? 'text-primary-foreground' : 'text-foreground'}`}>{days} days</Text></Pressable>)}</View></View>
            </View> : null}
            <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-border bg-card px-3"><Icon name="Search" size={17} className="text-muted-foreground"/><TextInput value={search} onChangeText={setSearch} placeholder="Search your reading list" placeholderTextColor="#92929a" className="h-11 flex-1 text-sm text-foreground"/></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5 max-h-10">{categoryOptions.map((item) => <Pressable key={item} onPress={() => setCategory(item)} className={`mr-2 rounded-full px-4 py-2 ${category === item ? 'bg-foreground' : 'bg-secondary'}`}><Text className={`text-xs font-medium ${category === item ? 'text-background' : 'text-muted-foreground'}`}>{item}</Text></Pressable>)}</ScrollView>
            {tab === 'Feeds' ? <View className="mb-2 rounded-2xl border border-border bg-card p-5"><View className="flex-row items-center justify-between"><View><Text className="text-base font-semibold text-foreground">Choose your sources</Text><Text className="mt-1 text-sm text-muted-foreground">All enabled feeds sync in small batches</Text></View><Text className="text-xs text-muted-foreground">{feeds.filter((feed) => feed.enabled).length} on</Text></View>{feeds.length === 0 ? <Text className="mt-3 text-sm leading-5 text-muted-foreground">Sync your OPML subscriptions to see and select individual feeds here.</Text> : null}</View> : null}
            </>}
            renderItem={renderListItem}
            ListEmptyComponent={<View className="items-center rounded-2xl border border-dashed border-border px-8 py-14"><View className="mb-4 h-12 w-12 items-center justify-center rounded-full bg-secondary"><Icon name="Inbox" size={21} className="text-muted-foreground"/></View><Text className="mb-1 font-semibold text-foreground">{tab === 'Feeds' ? 'No sources in this category' : 'Nothing here yet'}</Text><Text className="text-center text-sm text-muted-foreground">{tab === 'Feeds' ? 'Choose another category or sync your OPML subscriptions.' : category !== 'All stories' ? 'No downloaded stories in this OPML category yet. Try syncing again; some publishers may not provide a readable feed.' : 'Try a different search or sync your feeds to find something to read.'}</Text></View>}
            ListFooterComponent={<Pressable onPress={() => setShowSettings(true)} className="mt-2 items-center py-3"><Text className="text-sm font-medium text-primary">Manage feeds and reading preferences</Text></Pressable>}
          />}
          <View className="flex-row justify-around border-t border-border bg-background px-5 py-3 md:hidden">{(['Inbox','Saved','Feeds'] as const).map((item) => <Pressable key={item} onPress={() => { setTab(item); setSelected(null); }} className={Platform.OS === 'android' ? undefined : 'items-center gap-1 px-5 py-1'} style={Platform.OS === 'android' ? { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 4, gap: 4 } : undefined}><Icon name={item === 'Inbox' ? 'Inbox' : item === 'Saved' ? 'Bookmark' : 'Rss'} size={19} className={tab === item ? 'text-primary' : 'text-muted-foreground'}/><Text className={`text-[11px] ${tab === item ? 'font-semibold text-primary' : 'text-muted-foreground'}`}>{item}</Text></Pressable>)}</View>
        </View>
      </View>
    </SafeAreaView>
  );
}
