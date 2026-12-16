const TIMEOUT_MS = 6500;

function decodeHtmlEntities(text = '') {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'VeltechPlacementPortal/1.0 (+https://placement-event-system-app.vercel.app)',
        Accept: 'application/json, application/xml, text/xml, */*',
        ...(options.headers || {}),
      },
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url) {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function extractXmlTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  if (!match) return '';
  return match[1].replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim();
}

function parseGoogleNewsRss(xml = '') {
  const items = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  for (const rawItem of itemMatches.slice(0, 8)) {
    const title = decodeHtmlEntities(extractXmlTag(rawItem, 'title'));
    const link = extractXmlTag(rawItem, 'link');
    const pubDate = extractXmlTag(rawItem, 'pubDate');
    const source = decodeHtmlEntities(extractXmlTag(rawItem, 'source')) || 'Google News';
    const description = decodeHtmlEntities(extractXmlTag(rawItem, 'description'));
    if (title && link) {
      items.push({ title, link, pubDate, source, snippet: description });
    }
  }
  return items;
}

function normalizeHostname(rawUrl = '') {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

async function fetchWikipediaData(query) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=6&format=json&utf8=1`;
  const searchJson = await fetchJson(searchUrl);
  const searchHits = searchJson?.query?.search || [];
  if (!searchHits.length) {
    return { summary: null, results: [] };
  }

  // Prefer hits whose title or snippet looks like a company/organization when multiple exist
  const topTitle = searchHits[0].title;
  let summary = null;
  try {
    const sumJson = await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle.replace(/ /g, '_'))}`
    );
    if (sumJson && sumJson.type !== 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found') {
      summary = {
        title: sumJson.title || topTitle,
        subtitle: sumJson.description || 'Organization Profile',
        extract: sumJson.extract || '',
        image: sumJson.thumbnail?.source || sumJson.originalimage?.source || null,
        url: sumJson.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/ /g, '_'))}`,
      };
    }
  } catch {
    // Fallback to snippet if REST summary fails
  }

  const results = searchHits.map((hit) => ({
    title: `${hit.title} — Wikipedia`,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
    displayUrl: `en.wikipedia.org › wiki › ${hit.title.replace(/ /g, '_')}`,
    snippet: decodeHtmlEntities(hit.snippet),
    category: 'Reference',
    source: 'Wikipedia',
  }));

  return { summary, results };
}

async function fetchDuckDuckGoData(query) {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const data = await fetchJson(url);

  const facts = [];
  if (Array.isArray(data?.Infobox?.content)) {
    for (const item of data.Infobox.content) {
      if (item?.label && item?.value && typeof item.value === 'string') {
        facts.push({ label: item.label, value: decodeHtmlEntities(item.value) });
      }
    }
  }

  const related = [];
  if (Array.isArray(data?.RelatedTopics)) {
    for (const topic of data.RelatedTopics) {
      if (topic?.FirstURL && topic?.Text) {
        related.push({
          title: decodeHtmlEntities(topic.Text.split(' - ')[0] || topic.Text.slice(0, 80)),
          url: topic.FirstURL,
          displayUrl: normalizeHostname(topic.FirstURL) || 'duckduckgo.com',
          snippet: decodeHtmlEntities(topic.Text),
          category: 'Web Result',
          source: 'Web Knowledge',
        });
      }
    }
  }

  return {
    heading: data?.Heading || '',
    abstractText: data?.AbstractText || '',
    abstractUrl: data?.AbstractURL || '',
    officialWebsite: data?.Results?.[0]?.FirstURL || '',
    image: data?.Image ? (data.Image.startsWith('http') ? data.Image : `https://duckduckgo.com${data.Image}`) : null,
    facts: facts.slice(0, 8),
    related: related.slice(0, 4),
  };
}

async function fetchGoogleNews(query) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
  const xml = await fetchText(url);
  return parseGoogleNewsRss(xml);
}

function buildCuratedGoogleLinks(query, role = '') {
  const cleanQ = String(query || '').trim();
  const rolePart = role ? ` ${String(role).trim()}` : '';
  const encoded = encodeURIComponent(cleanQ);
  const encodedWithRole = encodeURIComponent(`${cleanQ}${rolePart}`);

  return [
    {
      title: `${cleanQ} — Google Web Search`,
      url: `https://www.google.com/search?q=${encoded}`,
      displayUrl: `www.google.com › search?q=${cleanQ}`,
      snippet: `Search Google for ${cleanQ} official company website, business model, products, campus hiring updates, and office locations.`,
      category: 'Google Search',
      source: 'Google',
    },
    {
      title: `${cleanQ}${rolePart} Careers & Hiring Process`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanQ}${rolePart} careers recruitment process`)}`,
      displayUrl: `www.google.com › search › careers`,
      snippet: `Explore ${cleanQ} campus recruitment rounds, technical assessments, role expectations, and official career portal openings.`,
      category: 'Careers',
      source: 'Google Careers Search',
    },
    {
      title: `${cleanQ}${rolePart} Interview Questions & Prep (GeeksforGeeks / LeetCode)`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanQ}${rolePart} interview experience questions`)}`,
      displayUrl: `www.google.com › search › interview-prep`,
      snippet: `Review recent campus placement interview experiences, coding questions, and HR round tips for ${cleanQ}.`,
      category: 'Interview Prep',
      source: 'Google Search',
    },
    {
      title: `${cleanQ} Employee Reviews & Salary Insights (AmbitionBox / Glassdoor)`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanQ} ambitionbox glassdoor salary reviews India`)}`,
      displayUrl: `www.google.com › search › reviews`,
      snippet: `Check work culture ratings, fresher CTC breakdowns, and employee reviews for ${cleanQ}.`,
      category: 'Reviews',
      source: 'Google Search',
    },
    {
      title: `${cleanQ} on LinkedIn`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:linkedin.com/company ${cleanQ}`)}`,
      displayUrl: `www.linkedin.com › company`,
      snippet: `View ${cleanQ} company size, leadership team, Veltech alumni working there, and recent announcements on LinkedIn.`,
      category: 'Network',
      source: 'LinkedIn via Google',
    },
  ];
}

async function researchCompany(rawQuery, role = '') {
  const query = String(rawQuery || '').trim();
  if (!query) {
    return {
      query: '',
      knowledgePanel: null,
      results: [],
      news: [],
      quickLinks: {},
    };
  }

  const startedAt = Date.now();
  const companySearchTerm = query.toLowerCase().includes('company') ? query : `${query}`;

  const [wikiOutcome, ddgOutcome, newsOutcome] = await Promise.allSettled([
    fetchWikipediaData(companySearchTerm),
    fetchDuckDuckGoData(query),
    fetchGoogleNews(`${query} company OR careers OR hiring`),
  ]);

  const wiki = wikiOutcome.status === 'fulfilled' ? wikiOutcome.value : { summary: null, results: [] };
  const ddg = ddgOutcome.status === 'fulfilled' ? ddgOutcome.value : null;
  const news = newsOutcome.status === 'fulfilled' ? newsOutcome.value : [];

  const officialWebsite = ddg?.officialWebsite || (ddg?.abstractUrl && !ddg.abstractUrl.includes('wikipedia.org') ? ddg.abstractUrl : '');
  const domain = normalizeHostname(officialWebsite);
  const faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128` : null;

  const summaryText = wiki.summary?.extract || ddg?.abstractText || '';
  const knowledgePanel =
    wiki.summary || ddg?.abstractText || officialWebsite || (ddg?.facts?.length || 0) > 0
      ? {
          title: wiki.summary?.title || ddg?.heading || query,
          subtitle: wiki.summary?.subtitle || 'Company & Organization Overview',
          summary: summaryText || `Search results and hiring resources for ${query}.`,
          image: wiki.summary?.image || ddg?.image || faviconUrl,
          favicon: faviconUrl,
          officialWebsite: officialWebsite || null,
          domain: domain || null,
          sourceUrl: wiki.summary?.url || ddg?.abstractUrl || `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          facts: ddg?.facts || [],
        }
      : {
          title: query,
          subtitle: 'Google Search Profile',
          summary: `Explore live news, careers, interview experiences, and official links for ${query}.`,
          image: faviconUrl,
          favicon: faviconUrl,
          officialWebsite: null,
          domain: null,
          sourceUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
          facts: [],
        };

  const curatedLinks = buildCuratedGoogleLinks(query, role);
  const newsAsResults = news.slice(0, 4).map((n) => ({
    title: n.title,
    url: n.link,
    displayUrl: `${n.source} • ${n.pubDate ? new Date(n.pubDate).toLocaleDateString() : 'Recent'}`,
    snippet: n.snippet || `Latest Google News coverage from ${n.source}.`,
    category: 'News',
    source: n.source,
  }));

  const combinedResults = [
    ...curatedLinks.slice(0, 2),
    ...wiki.results.slice(0, 3),
    ...newsAsResults,
    ...(ddg?.related || []),
    ...curatedLinks.slice(2),
  ];

  const encoded = encodeURIComponent(query);
  const roleSuffix = role ? encodeURIComponent(`${query} ${role}`) : encoded;

  return {
    query,
    role: String(role || '').trim(),
    elapsedMs: Date.now() - startedAt,
    knowledgePanel,
    results: combinedResults,
    news,
    quickLinks: {
      googleSearch: `https://www.google.com/search?q=${encoded}`,
      googleNews: `https://www.google.com/search?q=${encoded}&tbm=nws`,
      careers: `https://www.google.com/search?q=${encodeURIComponent(`${query} careers`)}`,
      interviewPrep: `https://www.google.com/search?q=${roleSuffix}+interview+questions`,
      reviews: `https://www.google.com/search?q=${encodeURIComponent(`${query} reviews salary ambitionbox glassdoor`)}`,
    },
  };
}

module.exports = {
  researchCompany,
};
