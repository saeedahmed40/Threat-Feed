/*
 * Threat Feed Watch — Native HTTPS feed repository (zero WebView).
 * Fetches NCSC UK, Dark Reading, SecurityWeek, ICO, Hacker News, and AI executive
 * summaries from saeedahmed40.com/Threat-Feed/data/summaries.json in parallel.
 * Author: Saeed Ahmed
 */
package com.saeedahmed40.threatfeed;

import android.content.Context;
import android.content.SharedPreferences;
import android.text.Html;
import android.util.Log;
import android.util.Xml;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.StringReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.regex.Pattern;

public final class FeedRepository {

    private static final String TAG = "ThreatFeedWatch";
    private static final String PREFS = "threatfeed_watch_cache";
    private static final String KEY_ITEMS = "items_json";

    private static final String SUMMARIES_URL = "https://saeedahmed40.com/Threat-Feed/data/summaries.json";
    private static final String HN_URL = "https://hn.algolia.com/api/v1/search_by_date?query=cybersecurity&tags=story&hitsPerPage=8";

    private static final String[][] RSS_SOURCES = new String[][] {
        { "NCSC UK", "https://www.ncsc.gov.uk/api/1/services/v1/report-rss-feed.xml" },
        { "Dark Reading", "https://www.darkreading.com/rss.xml" },
        { "SecurityWeek", "https://www.securityweek.com/feed/" },
        { "ICO", "https://news.google.com/rss/search?q=site%3Aico.org.uk%2Fabout-the-ico%2Fmedia-centre%2Fnews-and-blogs&hl=en-GB&gl=GB&ceid=GB%3Aen" }
    };

    private static final int TIMEOUT_MS = 10000;
    private static final int MAX_BYTES = 512 * 1024;
    private static final int MAX_PER_SOURCE = 8;
    private static final int MAX_TOTAL_ITEMS = 32;

    private static final Pattern CRIT_RE = Pattern.compile(
        "\\b(zero[- ]?day|0[- ]?day|rce|remote code execution|actively exploited|critical|ransomware|kev|cvss\\s*(9|10)|cve-\\d{4}-\\d+)\\b",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern HIGH_RE = Pattern.compile(
        "\\b(breach|malware|phishing|apt\\d*|exploit|vulnerabilit(y|ies)|backdoor|botnet|trojan|supply[- ]?chain|credential|extortion|attack|advisory|ddos|espionage)\\b",
        Pattern.CASE_INSENSITIVE);

    private static final Object[][] ATTACK_RULES = new Object[][] {
        { "T1190 · Public-Facing Exploit", Pattern.compile("\\b(cve-\\d{4}-\\d+|zero[- ]?day|0[- ]?day|rce|vulnerabilit|firewall|vpn|fortinet|ivanti|cisco|citrix|sharepoint|exchange|flaw|patch)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1566 · Phishing", Pattern.compile("\\b(phish|spearphish|smishing|vishing|social engineering|lure|malicious email|credential harvest)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1486 · Ransomware", Pattern.compile("\\b(ransomware|encrypt|extortion|lockbit|cl0p|akira|blackcat|qilin|ransom)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1078 · Valid Accounts", Pattern.compile("\\b(credential|password|mfa|token|session hijack|account takeover|stolen login|entra|active directory)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1195 · Supply Chain", Pattern.compile("\\b(supply[- ]?chain|npm|pypi|github|package|dependency|third[- ]?party|sdk|vendor compromise)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1059 · Scripting / Exec", Pattern.compile("\\b(powershell|bash|script|command execution|loader|dropper|payload|backdoor|trojan|malware)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1041 · Exfiltration", Pattern.compile("\\b(data breach|exfiltrat|stolen data|leak|exposed database|gdpr|ico|personal data)\\b", Pattern.CASE_INSENSITIVE) },
        { "T1498 · Network DoS", Pattern.compile("\\b(ddos|denial of service|botnet|disruption|outage)\\b", Pattern.CASE_INSENSITIVE) }
    };

    private static final String[] DATE_FORMATS = new String[] {
        "EEE, dd MMM yyyy HH:mm:ss Z",
        "EEE, dd MMM yyyy HH:mm:ss zzz",
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        "yyyy-MM-dd'T'HH:mm:ssXXX",
        "yyyy-MM-dd HH:mm:ss"
    };

    private static final class RawEntry {
        final String source;
        final String title;
        final String description;
        final String url;
        final String rawDate;

        RawEntry(String source, String title, String description, String url, String rawDate) {
            this.source = source;
            this.title = title;
            this.description = description;
            this.url = url;
            this.rawDate = rawDate;
        }
    }

    public List<FeedItem> loadCached(Context ctx) {
        List<FeedItem> out = new ArrayList<>();
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String raw = sp.getString(KEY_ITEMS, null);
            if (raw == null || raw.isEmpty()) return out;
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o != null) out.add(FeedItem.fromJson(o));
            }
        } catch (Exception e) {
            Log.w(TAG, "cache read failed", e);
        }
        return out;
    }

    private void saveCache(Context ctx, List<FeedItem> items) {
        try {
            JSONArray arr = new JSONArray();
            for (FeedItem item : items) arr.put(item.toJson());
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_ITEMS, arr.toString())
                .apply();
        } catch (Exception e) {
            Log.w(TAG, "cache write failed", e);
        }
    }

    public List<FeedItem> fetchLive(Context ctx) {
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            Future<Map<String, String>> summariesFuture = pool.submit(new Callable<Map<String, String>>() {
                @Override
                public Map<String, String> call() {
                    return fetchSummaries();
                }
            });

            List<Future<List<RawEntry>>> feedFutures = new ArrayList<>();
            for (final String[] src : RSS_SOURCES) {
                feedFutures.add(pool.submit(new Callable<List<RawEntry>>() {
                    @Override
                    public List<RawEntry> call() {
                        return fetchRss(src[0], src[1]);
                    }
                }));
            }
            feedFutures.add(pool.submit(new Callable<List<RawEntry>>() {
                @Override
                public List<RawEntry> call() {
                    return fetchHackerNews();
                }
            }));

            Map<String, String> aiSummaries = new HashMap<>();
            try {
                Map<String, String> res = summariesFuture.get();
                if (res != null) aiSummaries = res;
            } catch (Exception e) {
                Log.w(TAG, "summaries fetch failed", e);
            }

            LinkedHashMap<String, FeedItem> dedup = new LinkedHashMap<>();
            for (Future<List<RawEntry>> f : feedFutures) {
                try {
                    List<RawEntry> batch = f.get();
                    if (batch == null) continue;
                    for (RawEntry r : batch) {
                        if (r.title == null || r.title.isEmpty()) continue;
                        String key = (r.url != null && !r.url.isEmpty()) ? r.url : r.title.toLowerCase(Locale.ROOT);
                        if (dedup.containsKey(key)) continue;

                        String aiText = r.url != null ? aiSummaries.get(r.url) : null;
                        boolean hasAi = aiText != null && !aiText.isEmpty();
                        String body = hasAi ? aiText : cleanSummary(r.description);
                        if (body.isEmpty()) body = "Tap Open Article to read the full advisory from " + r.source + ".";

                        long ts = parseDateMs(r.rawDate);
                        String dateLabel = formatShortDate(ts);
                        String combined = r.title + " " + body;
                        String severity = classifySeverity(r.source, combined);
                        List<String> techs = mapAttackTechniques(combined);

                        dedup.put(key, new FeedItem(
                            r.title, r.source, body, hasAi,
                            r.url != null ? r.url : "",
                            dateLabel, ts, severity, techs
                        ));
                    }
                } catch (Exception e) {
                    Log.w(TAG, "feed task failed", e);
                }
            }

            List<FeedItem> items = new ArrayList<>(dedup.values());
            Collections.sort(items, new Comparator<FeedItem>() {
                @Override
                public int compare(FeedItem a, FeedItem b) {
                    return Long.compare(b.timestampMs, a.timestampMs);
                }
            });
            if (items.size() > MAX_TOTAL_ITEMS) {
                items = new ArrayList<>(items.subList(0, MAX_TOTAL_ITEMS));
            }
            if (!items.isEmpty()) {
                saveCache(ctx, items);
            }
            return items;
        } finally {
            pool.shutdownNow();
        }
    }

    private Map<String, String> fetchSummaries() {
        Map<String, String> map = new HashMap<>();
        try {
            String body = httpGet(SUMMARIES_URL);
            if (body == null || body.isEmpty()) return map;
            JSONObject root = new JSONObject(body);
            JSONObject items = root.optJSONObject("items");
            if (items == null) return map;
            JSONArray names = items.names();
            if (names == null) return map;
            for (int i = 0; i < names.length(); i++) {
                String url = names.optString(i, "");
                JSONObject entry = items.optJSONObject(url);
                if (entry != null) {
                    String summary = entry.optString("summary", "").trim();
                    if (!summary.isEmpty()) map.put(url, summary);
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "AI summaries unavailable: " + e.getMessage());
        }
        return map;
    }

    private List<RawEntry> fetchHackerNews() {
        List<RawEntry> out = new ArrayList<>();
        try {
            String body = httpGet(HN_URL);
            if (body == null || body.isEmpty()) return out;
            JSONObject root = new JSONObject(body);
            JSONArray hits = root.optJSONArray("hits");
            if (hits == null) return out;
            for (int i = 0; i < hits.length() && out.size() < MAX_PER_SOURCE; i++) {
                JSONObject h = hits.optJSONObject(i);
                if (h == null) continue;
                String title = h.optString("title", h.optString("story_title", "")).trim();
                if (title.isEmpty()) continue;
                String link = h.optString("url", "").trim();
                if (link.isEmpty()) {
                    link = "https://news.ycombinator.com/item?id=" + h.optString("objectID", "");
                }
                String text = h.optString("story_text", "");
                String date = h.optString("created_at", "");
                out.add(new RawEntry("Hacker News", title, text, link, date));
            }
        } catch (Exception e) {
            Log.w(TAG, "HN fetch failed: " + e.getMessage());
        }
        return out;
    }

    private List<RawEntry> fetchRss(String source, String feedUrl) {
        List<RawEntry> out = new ArrayList<>();
        try {
            String xml = httpGet(feedUrl);
            if (xml == null || xml.isEmpty()) return out;
            XmlPullParser p = Xml.newPullParser();
            p.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false);
            p.setInput(new StringReader(xml));

            boolean inEntry = false;
            String tag = null;
            String title = "", desc = "", link = "", pubDate = "";

            int event = p.getEventType();
            while (event != XmlPullParser.END_DOCUMENT && out.size() < MAX_PER_SOURCE) {
                if (event == XmlPullParser.START_TAG) {
                    tag = p.getName();
                    if ("item".equalsIgnoreCase(tag) || "entry".equalsIgnoreCase(tag)) {
                        inEntry = true;
                        title = ""; desc = ""; link = ""; pubDate = "";
                    } else if (inEntry && "link".equalsIgnoreCase(tag)) {
                        String href = p.getAttributeValue(null, "href");
                        if (href != null && !href.trim().isEmpty()) {
                            link = href.trim();
                        }
                    }
                } else if (event == XmlPullParser.TEXT && inEntry && tag != null) {
                    String txt = p.getText();
                    if (txt != null) {
                        if ("title".equalsIgnoreCase(tag) && title.isEmpty()) {
                            title = txt.trim();
                        } else if (("description".equalsIgnoreCase(tag) || "summary".equalsIgnoreCase(tag)
                                || "content".equalsIgnoreCase(tag) || "content:encoded".equalsIgnoreCase(tag))
                                && desc.isEmpty()) {
                            desc = txt.trim();
                        } else if ("link".equalsIgnoreCase(tag) && link.isEmpty()) {
                            link = txt.trim();
                        } else if (("pubDate".equalsIgnoreCase(tag) || "published".equalsIgnoreCase(tag)
                                || "updated".equalsIgnoreCase(tag) || "dc:date".equalsIgnoreCase(tag))
                                && pubDate.isEmpty()) {
                            pubDate = txt.trim();
                        }
                    }
                } else if (event == XmlPullParser.END_TAG) {
                    String endTag = p.getName();
                    if (inEntry && ("item".equalsIgnoreCase(endTag) || "entry".equalsIgnoreCase(endTag))) {
                        String cleanTitle = cleanSummary(title);
                        if (!cleanTitle.isEmpty()) {
                            out.add(new RawEntry(source, cleanTitle, desc, link, pubDate));
                        }
                        inEntry = false;
                    }
                    tag = null;
                }
                event = p.next();
            }
        } catch (Exception e) {
            Log.w(TAG, source + " RSS fetch failed: " + e.getMessage());
        }
        return out;
    }

    private String httpGet(String urlString) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlString).openConnection();
        conn.setConnectTimeout(TIMEOUT_MS);
        conn.setReadTimeout(TIMEOUT_MS);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestMethod("GET");
        conn.setRequestProperty("User-Agent", "ThreatFeedWatch/1.5 (WearOS)");
        conn.setRequestProperty("Accept", "application/json, application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5");

        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            conn.disconnect();
            throw new IllegalStateException("HTTP " + code);
        }
        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int total = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                int toWrite = Math.min(n, MAX_BYTES - total);
                if (toWrite > 0) {
                    bos.write(buf, 0, toWrite);
                    total += toWrite;
                }
                if (total >= MAX_BYTES) break;
            }
            return bos.toString(StandardCharsets.UTF_8.name());
        } finally {
            conn.disconnect();
        }
    }

    private static String cleanSummary(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        String plain = Html.fromHtml(raw, Html.FROM_HTML_MODE_LEGACY).toString();
        plain = plain.replace('\u00A0', ' ').replaceAll("\\s+", " ").trim();
        if (plain.length() > 420) {
            plain = plain.substring(0, 417).trim() + "…";
        }
        return plain;
    }

    private static String classifySeverity(String source, String text) {
        if (CRIT_RE.matcher(text).find()) return FeedItem.SEV_CRITICAL;
        if ("NCSC UK".equals(source) || HIGH_RE.matcher(text).find()) return FeedItem.SEV_HIGH;
        return FeedItem.SEV_MEDIUM;
    }

    private static List<String> mapAttackTechniques(String text) {
        List<String> out = new ArrayList<>();
        for (Object[] rule : ATTACK_RULES) {
            Pattern p = (Pattern) rule[1];
            if (p.matcher(text).find()) {
                out.add((String) rule[0]);
                if (out.size() >= 3) break;
            }
        }
        return out;
    }

    private static long parseDateMs(String raw) {
        if (raw == null || raw.isEmpty()) return 0L;
        String trimmed = raw.trim();
        for (String fmt : DATE_FORMATS) {
            try {
                SimpleDateFormat sdf = new SimpleDateFormat(fmt, Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = sdf.parse(trimmed);
                if (d != null) return d.getTime();
            } catch (ParseException ignored) {
            }
        }
        return 0L;
    }

    private static String formatShortDate(long ts) {
        if (ts <= 0L) return "Live";
        long diffMin = Math.max(0L, (System.currentTimeMillis() - ts) / 60000L);
        if (diffMin < 60) return diffMin <= 1 ? "Now" : (diffMin + "m ago");
        long diffHr = diffMin / 60;
        if (diffHr < 24) return diffHr + "h ago";
        long diffDay = diffHr / 24;
        if (diffDay < 7) return diffDay + "d ago";
        return new SimpleDateFormat("dd MMM", Locale.UK).format(new Date(ts));
    }
}
