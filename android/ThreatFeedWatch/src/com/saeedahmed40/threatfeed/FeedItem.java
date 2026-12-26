/*
 * Threat Feed Watch — Data model for a single cybersecurity alert / story.
 * Author: Saeed Ahmed
 */
package com.saeedahmed40.threatfeed;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public final class FeedItem {
    public static final String SEV_CRITICAL = "CRITICAL";
    public static final String SEV_HIGH = "HIGH";
    public static final String SEV_MEDIUM = "MEDIUM";

    public final String title;
    public final String source;
    public final String summary;
    public final boolean hasAiSummary;
    public final String url;
    public final String dateLabel;
    public final long timestampMs;
    public final String severity;
    public final List<String> techniques;

    public FeedItem(String title, String source, String summary, boolean hasAiSummary,
                    String url, String dateLabel, long timestampMs, String severity,
                    List<String> techniques) {
        this.title = title;
        this.source = source;
        this.summary = summary;
        this.hasAiSummary = hasAiSummary;
        this.url = url;
        this.dateLabel = dateLabel;
        this.timestampMs = timestampMs;
        this.severity = severity;
        this.techniques = techniques;
    }

    public JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("title", title);
            o.put("source", source);
            o.put("summary", summary);
            o.put("ai", hasAiSummary);
            o.put("url", url);
            o.put("date", dateLabel);
            o.put("ts", timestampMs);
            o.put("sev", severity);
            JSONArray t = new JSONArray();
            for (String tech : techniques) t.put(tech);
            o.put("techs", t);
        } catch (Exception ignored) {
        }
        return o;
    }

    public static FeedItem fromJson(JSONObject o) {
        List<String> techs = new ArrayList<>();
        JSONArray arr = o.optJSONArray("techs");
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                String s = arr.optString(i, "");
                if (!s.isEmpty()) techs.add(s);
            }
        }
        return new FeedItem(
            o.optString("title", ""),
            o.optString("source", ""),
            o.optString("summary", ""),
            o.optBoolean("ai", false),
            o.optString("url", ""),
            o.optString("date", ""),
            o.optLong("ts", 0L),
            o.optString("sev", SEV_MEDIUM),
            techs
        );
    }
}
