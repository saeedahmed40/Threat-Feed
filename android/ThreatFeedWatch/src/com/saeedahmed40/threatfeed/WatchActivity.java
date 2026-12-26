/*
 * Threat Feed Watch — Standalone Wear OS 3–6 (API 30–36) app.
 * Native true-black OLED UI with round/square screen adaptation, rotary crown/bezel
 * scrolling, >=48dp touch targets, offline cache, and predictive back / swipe-to-dismiss.
 * Author: Saeed Ahmed
 */
package com.saeedahmed40.threatfeed;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextClock;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class WatchActivity extends Activity {

    private static final int COLOR_BG = 0xFF000000;
    private static final int COLOR_SURFACE = 0xFF1C1C1C;
    private static final int COLOR_SURFACE_ACTIVE = 0xFF162C1B;
    private static final int COLOR_BORDER = 0xFF2E2E2E;
    private static final int COLOR_ACCENT = 0xFF1BCA32;
    private static final int COLOR_TEAL = 0xFF1BCA32;
    private static final int COLOR_TEXT = 0xFFFFFFFF;
    private static final int COLOR_TEXT_SEC = 0xFFCFCFCF;
    private static final int COLOR_TEXT_DIM = 0xFF8B8B8B;
    private static final int COLOR_CRIT = 0xFFFF5F57;
    private static final int COLOR_HIGH = 0xFFFEBC2E;
    private static final int COLOR_CYAN = 0xFF28C840;
    private static final int COLOR_RIPPLE = 0x331BCA32;

    private static final String FILTER_ALL = "ALL";
    private static final String FILTER_CRITICAL = "CRITICAL";
    private static final String FILTER_NCSC = "NCSC";
    private static final String FILTER_NEWS = "NEWS";

    private final FeedRepository repo = new FeedRepository();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private ExecutorService ioExecutor;

    private FrameLayout root;
    private ScrollView feedScroll;
    private LinearLayout feedContainer;
    private LinearLayout cardsContainer;
    private TextView statusView;
    private ProgressBar loadingBar;

    private ScrollView detailScroll;
    private LinearLayout detailContainer;

    private final List<TextView> filterButtons = new ArrayList<>();
    private final List<FeedItem> allItems = new ArrayList<>();
    private String activeFilter = FILTER_ALL;
    private boolean showingDetail = false;
    private boolean isFetching = false;
    private boolean isRoundScreen = false;
    private int insetLeft = 0, insetTop = 0, insetRight = 0, insetBottom = 0;

    private Object backCallback;
    private boolean backRegistered = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        ioExecutor = Executors.newSingleThreadExecutor();
        isRoundScreen = getResources().getConfiguration().isScreenRound();

        root = new FrameLayout(this);
        root.setBackgroundColor(COLOR_BG);

        buildFeedScreen();
        buildDetailScreen();

        root.addView(feedScroll, matchParent());
        root.addView(detailScroll, matchParent());
        detailScroll.setVisibility(View.GONE);

        setContentView(root);
        setupInsets();
        applyWatchPadding();

        // Load cached alerts immediately for instant cold start on wrist, then sync live.
        List<FeedItem> cached = repo.loadCached(this);
        if (!cached.isEmpty()) {
            allItems.addAll(cached);
            renderCards();
        }
        refreshFeeds();
        focusActiveScroller();
        updateBackCallback();
    }

    private void buildFeedScreen() {
        feedScroll = createRotaryScrollView();
        feedContainer = new LinearLayout(this);
        feedContainer.setOrientation(LinearLayout.VERTICAL);
        feedContainer.setGravity(Gravity.CENTER_HORIZONTAL);
        feedScroll.addView(feedContainer, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // Glanceable watch time at top (Wear OS design guideline).
        feedContainer.addView(createWatchClock());

        // Brand title (Wazuh SOC header).
        TextView title = new TextView(this);
        title.setText("THREAT FEED · SOC");
        title.setTextColor(COLOR_ACCENT);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        title.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = wrapWidthMatch(0, dp(2), 0, dp(2));
        feedContainer.addView(title, titleLp);

        // Live status line.
        statusView = new TextView(this);
        statusView.setText(R.string.status_syncing);
        statusView.setTextColor(COLOR_TEXT_DIM);
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        statusView.setGravity(Gravity.CENTER);
        feedContainer.addView(statusView, wrapWidthMatch(0, 0, 0, dp(6)));

        // Compact loading progress bar.
        loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        loadingBar.setIndeterminate(true);
        loadingBar.setIndeterminateTintList(ColorStateList.valueOf(COLOR_ACCENT));
        LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(3));
        barLp.setMargins(dp(12), 0, dp(12), dp(8));
        feedContainer.addView(loadingBar, barLp);

        // 2x2 filter pill grid (avoids horizontal scrolling conflicts with Wear OS swipe-to-dismiss).
        LinearLayout row1 = createFilterRow(
            FILTER_ALL, getString(R.string.filter_all),
            FILTER_CRITICAL, getString(R.string.filter_critical));
        LinearLayout row2 = createFilterRow(
            FILTER_NCSC, getString(R.string.filter_ncsc),
            FILTER_NEWS, getString(R.string.filter_news));
        feedContainer.addView(row1, wrapWidthMatch(0, 0, 0, dp(6)));
        feedContainer.addView(row2, wrapWidthMatch(0, 0, 0, dp(10)));
        updateFilterStyles();

        // Alert cards list.
        cardsContainer = new LinearLayout(this);
        cardsContainer.setOrientation(LinearLayout.VERTICAL);
        feedContainer.addView(cardsContainer, wrapWidthMatch(0, 0, 0, dp(10)));

        // Bottom Refresh pill button (>= 48dp height for Wear OS touch-target compliance).
        TextView refreshBtn = createActionPill(getString(R.string.btn_refresh), true);
        refreshBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                refreshFeeds();
            }
        });
        feedContainer.addView(refreshBtn, wrapWidthMatch(0, dp(4), 0, dp(4)));
    }

    private void buildDetailScreen() {
        detailScroll = createRotaryScrollView();
        detailContainer = new LinearLayout(this);
        detailContainer.setOrientation(LinearLayout.VERTICAL);
        detailContainer.setGravity(Gravity.CENTER_HORIZONTAL);
        detailScroll.addView(detailContainer, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    private ScrollView createRotaryScrollView() {
        final ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(COLOR_BG);
        sv.setFillViewport(true);
        sv.setVerticalScrollBarEnabled(true);
        sv.setScrollbarFadingEnabled(true);
        sv.setFocusable(true);
        sv.setFocusableInTouchMode(true);
        sv.setOnGenericMotionListener(new View.OnGenericMotionListener() {
            @Override
            public boolean onGenericMotion(View v, MotionEvent event) {
                if (event.getAction() == MotionEvent.ACTION_SCROLL
                        && event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) {
                    float delta = -event.getAxisValue(MotionEvent.AXIS_SCROLL)
                        * ViewConfiguration.get(WatchActivity.this).getScaledVerticalScrollFactor();
                    sv.smoothScrollBy(0, Math.round(delta));
                    return true;
                }
                return false;
            }
        });
        return sv;
    }

    private TextClock createWatchClock() {
        TextClock clock = new TextClock(this);
        clock.setTextColor(COLOR_TEXT_SEC);
        clock.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        clock.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        clock.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lp = wrapWidthMatch(0, 0, 0, dp(4));
        clock.setLayoutParams(lp);
        return clock;
    }

    private LinearLayout createFilterRow(String keyA, String labelA, String keyB, String labelB) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);

        TextView a = createFilterPill(keyA, labelA);
        TextView b = createFilterPill(keyB, labelB);

        LinearLayout.LayoutParams lpA = new LinearLayout.LayoutParams(0, dp(48), 1f);
        lpA.setMarginEnd(dp(4));
        LinearLayout.LayoutParams lpB = new LinearLayout.LayoutParams(0, dp(48), 1f);
        lpB.setMarginStart(dp(4));

        row.addView(a, lpA);
        row.addView(b, lpB);
        return row;
    }

    private TextView createFilterPill(final String filterKey, String label) {
        TextView tv = new TextView(this);
        tv.setTag(filterKey);
        tv.setText(label);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        tv.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setMinHeight(dp(48));
        tv.setSingleLine(true);
        tv.setEllipsize(TextUtils.TruncateAt.END);
        tv.setPadding(dp(8), dp(6), dp(8), dp(6));
        tv.setContentDescription("Filter: " + label);
        tv.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                activeFilter = filterKey;
                updateFilterStyles();
                renderCards();
            }
        });
        filterButtons.add(tv);
        return tv;
    }

    private void updateFilterStyles() {
        for (TextView btn : filterButtons) {
            boolean active = activeFilter.equals(btn.getTag());
            btn.setTextColor(active ? COLOR_ACCENT : COLOR_TEXT_SEC);
            btn.setBackground(pillDrawable(
                active ? COLOR_SURFACE_ACTIVE : COLOR_SURFACE,
                active ? COLOR_ACCENT : COLOR_BORDER,
                dp(24)));
        }
    }

    private void refreshFeeds() {
        if (isFetching) return;
        isFetching = true;
        loadingBar.setVisibility(View.VISIBLE);
        statusView.setText(R.string.status_syncing);

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                final List<FeedItem> fetched = repo.fetchLive(WatchActivity.this);
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (isFinishing() || isDestroyed()) return;
                        isFetching = false;
                        loadingBar.setVisibility(View.GONE);
                        if (!fetched.isEmpty()) {
                            allItems.clear();
                            allItems.addAll(fetched);
                            statusView.setText(getString(R.string.status_live, allItems.size()));
                            renderCards();
                        } else if (!allItems.isEmpty()) {
                            statusView.setText(getString(R.string.status_cached, allItems.size()));
                        } else {
                            statusView.setText(R.string.status_offline);
                            renderCards();
                        }
                    }
                });
            }
        });
    }

    private void renderCards() {
        cardsContainer.removeAllViews();
        List<FeedItem> filtered = new ArrayList<>();
        for (FeedItem item : allItems) {
            if (matchesFilter(item)) filtered.add(item);
        }

        if (filtered.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText(allItems.isEmpty() ? getString(R.string.status_offline) : getString(R.string.msg_no_matches));
            empty.setTextColor(COLOR_TEXT_DIM);
            empty.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
            empty.setGravity(Gravity.CENTER);
            empty.setPadding(dp(8), dp(14), dp(8), dp(14));
            cardsContainer.addView(empty, wrapWidthMatch(0, 0, 0, 0));
            return;
        }

        for (final FeedItem item : filtered) {
            cardsContainer.addView(createAlertCard(item), wrapWidthMatch(0, 0, 0, dp(8)));
        }
    }

    private boolean matchesFilter(FeedItem item) {
        if (FILTER_CRITICAL.equals(activeFilter)) {
            return FeedItem.SEV_CRITICAL.equals(item.severity);
        }
        if (FILTER_NCSC.equals(activeFilter)) {
            return "NCSC UK".equals(item.source) || "ICO".equals(item.source);
        }
        if (FILTER_NEWS.equals(activeFilter)) {
            return !"NCSC UK".equals(item.source);
        }
        return true;
    }

    private View createAlertCard(final FeedItem item) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setMinimumHeight(dp(56));
        card.setPadding(dp(12), dp(10), dp(12), dp(10));
        card.setBackground(pillDrawable(COLOR_SURFACE, COLOR_BORDER, dp(18)));
        card.setClickable(true);
        card.setFocusable(true);

        // Top metadata row: severity tag + source + relative time.
        LinearLayout meta = new LinearLayout(this);
        meta.setOrientation(LinearLayout.HORIZONTAL);
        meta.setGravity(Gravity.CENTER_VERTICAL);

        TextView sev = new TextView(this);
        sev.setText(shortSeverity(item.severity));
        sev.setTextColor(severityColor(item.severity));
        sev.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
        sev.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        meta.addView(sev);

        TextView src = new TextView(this);
        src.setText(" · " + item.source);
        src.setTextColor("NCSC UK".equals(item.source) ? COLOR_CYAN : COLOR_TEXT_DIM);
        src.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);
        src.setSingleLine(true);
        src.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams srcLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        meta.addView(src, srcLp);

        TextView time = new TextView(this);
        time.setText(item.dateLabel);
        time.setTextColor(COLOR_TEXT_DIM);
        time.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
        time.setTypeface(Typeface.MONOSPACE);
        meta.addView(time);

        card.addView(meta, wrapWidthMatch(0, 0, 0, dp(4)));

        // Concise scannable headline.
        TextView headline = new TextView(this);
        headline.setText(item.title);
        headline.setTextColor(COLOR_TEXT);
        headline.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        headline.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        headline.setMaxLines(3);
        headline.setEllipsize(TextUtils.TruncateAt.END);
        headline.setLineSpacing(0f, 1.12f);
        card.addView(headline, wrapWidthMatch(0, 0, 0, dp(4)));

        // Optional ATT&CK / AI brief footer line.
        StringBuilder footerText = new StringBuilder();
        if (item.hasAiSummary) footerText.append("AI BRIEF");
        if (!item.techniques.isEmpty()) {
            if (footerText.length() > 0) footerText.append(" · ");
            footerText.append(item.techniques.get(0));
        }
        if (footerText.length() > 0) {
            TextView foot = new TextView(this);
            foot.setText(footerText.toString());
            foot.setTextColor(COLOR_TEAL);
            foot.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
            foot.setTypeface(Typeface.MONOSPACE);
            foot.setSingleLine(true);
            foot.setEllipsize(TextUtils.TruncateAt.END);
            card.addView(foot, wrapWidthMatch(0, 0, 0, 0));
        }

        card.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openDetail(item);
            }
        });
        return card;
    }

    private void openDetail(final FeedItem item) {
        detailContainer.removeAllViews();
        detailContainer.addView(createWatchClock());

        // Severity + Wazuh rule level + source header.
        TextView meta = new TextView(this);
        meta.setText(shortSeverity(item.severity) + " · " + item.source + " · " + item.dateLabel);
        meta.setTextColor(severityColor(item.severity));
        meta.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        meta.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        meta.setGravity(Gravity.CENTER);
        detailContainer.addView(meta, wrapWidthMatch(0, dp(2), 0, dp(6)));

        // Full title.
        TextView title = new TextView(this);
        title.setText(item.title);
        title.setTextColor(COLOR_TEXT);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
        title.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        title.setLineSpacing(0f, 1.15f);
        detailContainer.addView(title, wrapWidthMatch(0, 0, 0, dp(10)));

        // Executive brief card.
        LinearLayout briefCard = new LinearLayout(this);
        briefCard.setOrientation(LinearLayout.VERTICAL);
        briefCard.setPadding(dp(12), dp(10), dp(12), dp(10));
        briefCard.setBackground(pillDrawable(COLOR_SURFACE, item.hasAiSummary ? COLOR_ACCENT : COLOR_BORDER, dp(16)));

        TextView briefLabel = new TextView(this);
        briefLabel.setText(item.hasAiSummary ? R.string.label_ai_brief : R.string.label_summary);
        briefLabel.setTextColor(COLOR_TEAL);
        briefLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
        briefLabel.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        briefCard.addView(briefLabel, wrapWidthMatch(0, 0, 0, dp(4)));

        TextView briefBody = new TextView(this);
        briefBody.setText(item.summary);
        briefBody.setTextColor(COLOR_TEXT_SEC);
        briefBody.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        briefBody.setLineSpacing(0f, 1.2f);
        briefCard.addView(briefBody, wrapWidthMatch(0, 0, 0, 0));

        detailContainer.addView(briefCard, wrapWidthMatch(0, 0, 0, dp(10)));

        // MITRE ATT&CK chips.
        if (!item.techniques.isEmpty()) {
            TextView atkHeader = new TextView(this);
            atkHeader.setText(R.string.label_attack);
            atkHeader.setTextColor(COLOR_TEXT_DIM);
            atkHeader.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f);
            atkHeader.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            detailContainer.addView(atkHeader, wrapWidthMatch(dp(4), 0, dp(4), dp(4)));

            for (String tech : item.techniques) {
                TextView chip = new TextView(this);
                chip.setText(tech);
                chip.setTextColor(COLOR_CYAN);
                chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
                chip.setTypeface(Typeface.MONOSPACE);
                chip.setPadding(dp(10), dp(7), dp(10), dp(7));
                chip.setBackground(pillDrawable(COLOR_SURFACE_ACTIVE, COLOR_ACCENT, dp(10)));
                detailContainer.addView(chip, wrapWidthMatch(0, 0, 0, dp(6)));
            }
        }

        // Open article button (if URL exists).
        if (item.url != null && item.url.startsWith("https://")) {
            TextView openBtn = createActionPill(getString(R.string.btn_open_link), true);
            openBtn.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    openExternal(item.url);
                }
            });
            detailContainer.addView(openBtn, wrapWidthMatch(0, dp(6), 0, dp(6)));
        }

        // Back pill button (>= 48dp touch target).
        TextView backBtn = createActionPill(getString(R.string.btn_back), false);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                closeDetail();
            }
        });
        detailContainer.addView(backBtn, wrapWidthMatch(0, dp(2), 0, dp(4)));

        showingDetail = true;
        feedScroll.setVisibility(View.GONE);
        detailScroll.setVisibility(View.VISIBLE);
        detailScroll.scrollTo(0, 0);
        focusActiveScroller();
        updateBackCallback();
    }

    private void closeDetail() {
        showingDetail = false;
        detailScroll.setVisibility(View.GONE);
        feedScroll.setVisibility(View.VISIBLE);
        focusActiveScroller();
        updateBackCallback();
    }

    private void openExternal(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.msg_no_browser, Toast.LENGTH_LONG).show();
        }
    }

    private TextView createActionPill(String label, boolean primary) {
        TextView btn = new TextView(this);
        btn.setText(label);
        btn.setTextColor(primary ? 0xFF0A0C0E : COLOR_TEXT);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        btn.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setMinHeight(dp(48));
        btn.setPadding(dp(14), dp(12), dp(14), dp(12));
        btn.setBackground(pillDrawable(
            primary ? COLOR_ACCENT : COLOR_SURFACE,
            primary ? COLOR_ACCENT : COLOR_BORDER,
            dp(24)));
        btn.setClickable(true);
        btn.setFocusable(true);
        return btn;
    }

    private RippleDrawable pillDrawable(int fillColor, int strokeColor, int radiusPx) {
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(radiusPx);
        bg.setColor(fillColor);
        bg.setStroke(dp(1), strokeColor);
        return new RippleDrawable(ColorStateList.valueOf(COLOR_RIPPLE), bg, null);
    }

    private static String shortSeverity(String sev) {
        if (FeedItem.SEV_CRITICAL.equals(sev)) return "LVL 14 · CRIT";
        if (FeedItem.SEV_HIGH.equals(sev)) return "LVL 10 · HIGH";
        return "LVL 6 · MED";
    }

    private static int severityColor(String sev) {
        if (FeedItem.SEV_CRITICAL.equals(sev)) return COLOR_CRIT;
        if (FeedItem.SEV_HIGH.equals(sev)) return COLOR_HIGH;
        return COLOR_CYAN;
    }

    // ---- Round & square Wear OS screen adaptation --------------------------------------

    private void setupInsets() {
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                isRoundScreen = isRoundScreen || insets.isRound();
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                insetLeft = bars.left;
                insetTop = bars.top;
                insetRight = bars.right;
                insetBottom = bars.bottom;
                applyWatchPadding();
                return WindowInsets.CONSUMED;
            }
        });
        root.requestApplyInsets();
    }

    private void applyWatchPadding() {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int hPad;
        int topPad;
        int bottomPad;
        if (isRoundScreen) {
            // Circular-safe insets: keeps headers, cards, and bottom CTA inside the round dial.
            hPad = Math.max(dp(16), (int) (dm.widthPixels * 0.10f));
            topPad = Math.max(dp(20), (int) (dm.heightPixels * 0.14f));
            bottomPad = Math.max(dp(36), (int) (dm.heightPixels * 0.24f));
        } else {
            hPad = dp(10);
            topPad = dp(10);
            bottomPad = dp(20);
        }
        int l = hPad + insetLeft;
        int t = topPad + insetTop;
        int r = hPad + insetRight;
        int b = bottomPad + insetBottom;
        if (feedContainer != null) feedContainer.setPadding(l, t, r, b);
        if (detailContainer != null) detailContainer.setPadding(l, t, r, b);
    }

    private void focusActiveScroller() {
        ScrollView active = showingDetail ? detailScroll : feedScroll;
        if (active != null) active.requestFocus();
    }

    // ---- Predictive back & swipe-to-dismiss --------------------------------------------

    private void updateBackCallback() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (backCallback == null) {
            backCallback = new OnBackInvokedCallback() {
                @Override
                public void onBackInvoked() {
                    if (showingDetail) closeDetail();
                }
            };
        }
        OnBackInvokedDispatcher d = getOnBackInvokedDispatcher();
        if (showingDetail && !backRegistered) {
            d.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, (OnBackInvokedCallback) backCallback);
            backRegistered = true;
        } else if (!showingDetail && backRegistered) {
            d.unregisterOnBackInvokedCallback((OnBackInvokedCallback) backCallback);
            backRegistered = false;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (showingDetail) {
            closeDetail();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        isRoundScreen = newConfig.isScreenRound();
        applyWatchPadding();
    }

    @Override
    protected void onResume() {
        super.onResume();
        focusActiveScroller();
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backRegistered && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) backCallback);
            backRegistered = false;
        }
        if (ioExecutor != null) ioExecutor.shutdownNow();
        super.onDestroy();
    }

    // ---- Layout helpers ----------------------------------------------------------------

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static FrameLayout.LayoutParams matchParent() {
        return new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private static LinearLayout.LayoutParams wrapWidthMatch(int l, int t, int r, int b) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(l, t, r, b);
        return lp;
    }
}
