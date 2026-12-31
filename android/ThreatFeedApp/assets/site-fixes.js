/*
 * Threat Feed page fixes & adaptive Android ergonomics, injected by the app. Author: Saeed Ahmed
 *
 * 1. The Stream / Severity / Sector pill handlers call updatePillStyles(), which older builds of
 *    the page did not define, so clicks threw a ReferenceError before renderAll() could run.
 * 2. Live news stories without sectors get inferred sectors from title/summary.
 * 3. Adaptive input parity for tablets, foldables, desktops, ChromeOS, and Android XR:
 *    - Visible focus rings for keyboard / D-pad / XR controller navigation.
 *    - Ctrl+F search focus helper (__tfFocusSearch).
 *    - Inspector drawer state synced with Android predictive back & Escape (__tfCloseDrawer).
 */
(function () {
  if (window.__tfSiteFix) return;
  window.__tfSiteFix = true;

  var ACTIVE = 'px-2.5 py-1 rounded text-xs font-semibold bg-emeraldPulse/20 text-emeraldPulse border border-emeraldPulse/60 transition cursor-pointer';
  var INACTIVE = 'px-2.5 py-1 rounded text-xs font-medium bg-obsidian text-[#CFCFCF] border border-borderDark hover:border-gray-500 hover:text-white transition cursor-pointer';

  if (typeof window.updatePillStyles !== 'function') {
    window.updatePillStyles = function (selector, key, value) {
      var base = selector.replace(/^\./, '');
      document.querySelectorAll(selector).forEach(function (b) {
        b.className = base + ' ' + (b.dataset[key] === value ? ACTIVE : INACTIVE);
      });
    };
  }

  var FIN = 'Financial Services (FCA SYSC 15A)';
  var CNI = 'Critical National Infrastructure';
  var ENT = 'Enterprise / SME IT';

  var RULES = [
    [FIN, /\b(bank(s|ing)?|financial|finance|fintech|payments?|card(holder)?s?|credit|insur(er|ance)|FCA|PRA|trading|crypto(currency)?|bitcoin|wallets?|exchange|building society|mortgages?|lenders?|ATMs?|SWIFT|fraud|money laundering|invest(ment|or)s?|pension)\b/i],
    [CNI, /\b(critical (national )?infrastructure|CNI|OT|ICS|SCADA|PLCs?|industrial|energy|power|grid|utilit(y|ies)|water|nuclear|oil|gas|pipelines?|transport|rail(way)?|aviation|airports?|airlines?|ports?|maritime|shipping|NHS|hospitals?|health(care)?|medical|manufactur(er|ing)|food|agricultur(e|al)|farm(s|ing)?|cold.chain|refrigerat\w*|defen[cs]e|military|government|council|ministry|MoD|elections?)\b/i],
    [ENT, /\b(retail(er|ers)?|shops?|e-?commerce|telecoms?|telco|mobile operators?|broadband|ISPs?|O2|Vodafone|BT|EE|Virgin Media|TalkTalk|SMEs?|small business(es)?|enterprises?|Microsoft|Windows|Office|Outlook|Exchange|SharePoint|Azure|AWS|cloud|SaaS|WordPress|plugins?|Chrome|browsers?|Linux|Android|iOS|Apple|VPNs?|firewalls?|routers?|Fortinet|FortiGate|Cisco|Ivanti|Citrix|NetScaler|Palo Alto|PAN-OS|Oracle|SAP|VMware|ransomware|phishing|email|software|apps?|developers?|npm|PyPI|GitHub|supply chain|data breach|customers?)\b/i]
  ];

  function inferSectors(text) {
    var out = [];
    RULES.forEach(function (r) { if (r[1].test(text)) out.push(r[0]); });
    return out.length ? out : [ENT];
  }

  function tag(item) {
    if (item && item.isLiveNews && !(item.sectors && item.sectors.length)) {
      item.sectors = inferSectors((item.title || '') + ' ' + (item.summary || '') + ' ' + (item.outlet || ''));
    }
    return item;
  }

  if (typeof window.normalizeLiveNewsItem === 'function') {
    var original = window.normalizeLiveNewsItem;
    window.normalizeLiveNewsItem = function () { return tag(original.apply(this, arguments)); };
  }

  try { if (typeof INTEL_FEED !== 'undefined') INTEL_FEED.forEach(tag); } catch (e) {}

  try {
    updatePillStyles('.source-pill', 'source', state.selectedSource);
    updatePillStyles('.severity-pill', 'severity', state.selectedSeverity);
    updatePillStyles('.sector-pill', 'sector', state.selectedSector);
    if (typeof renderAll === 'function') renderAll();
  } catch (e) {}

  // Adaptive keyboard, mouse, and XR focus-visible styling.
  try {
    var style = document.createElement('style');
    style.id = 'tf-android-adaptive';
    style.textContent =
      'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,[tabindex]:focus-visible{' +
      'outline:2px solid #1BCA32 !important;outline-offset:2px !important;border-radius:4px;}' +
      'html{scroll-behavior:smooth;}' +
      '@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto;}}';
    document.head.appendChild(style);
  } catch (e) {}

  // Search & Anki Dojo shortcut helpers invoked by MainActivity on Ctrl+F / Ctrl+K.
  window.__tfFocusSearch = function () {
    var el = document.getElementById('global-search') || document.querySelector('input[type="search"],input[type="text"]');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      if (typeof el.select === 'function') el.select();
    }
  };

  window.__tfFocusAnki = function () {
    var el = document.getElementById('section-anki');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Inspector drawer & Anki modal integration with Android predictive back & Escape key.
  window.__tfCloseDrawer = function () {
    var modal = document.getElementById('anki-card-modal');
    if (modal && modal.open && window.AnkiDojo && typeof window.AnkiDojo.closeAddModal === 'function') {
      window.AnkiDojo.closeAddModal();
      return;
    }
    if (typeof window.closeInspector === 'function') {
      window.closeInspector();
    }
  };

  function syncDrawerState() {
    if (!window.AndroidBridge || typeof window.AndroidBridge.setDrawerOpen !== 'function') return;
    var drawer = document.getElementById('inspector-drawer');
    var modal = document.getElementById('anki-card-modal');
    var open = !!(drawer && !drawer.classList.contains('translate-x-full')) || !!(modal && modal.open);
    window.AndroidBridge.setDrawerOpen(open);
  }

  try {
    var drawer = document.getElementById('inspector-drawer');
    if (drawer && typeof MutationObserver === 'function') {
      new MutationObserver(syncDrawerState).observe(drawer, { attributes: true, attributeFilter: ['class'] });
    }
    var modal = document.getElementById('anki-card-modal');
    if (modal && typeof MutationObserver === 'function') {
      new MutationObserver(syncDrawerState).observe(modal, { attributes: true, attributeFilter: ['open'] });
    }
    syncDrawerState();
  } catch (e) {}
})();
