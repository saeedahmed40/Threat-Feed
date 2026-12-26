# Threat-Feed
Empowering Individuals with Threat Intelligence

This project seeks to enable those entering or in the cybersecurity space in the UK keep up to date.

# Project Goals
 - Collect and curate threat data from various reliable sources.
 - Present information in a clear and understandable format.
 - Provide actionable advice based on the threat landscape.
   
# How It Works
This project leverages a user-friendly interface to deliver timely cybersecurity information and threat intelligence directly to the public. The platform aggregates and processes RSS feeds from reputable cybersecurity sources to provide:

  - Real-time updates on the latest threats, vulnerabilities, and security incidents.
  - Curated content presented in a clear and concise format.
  - Actionable advice based on the aggregated threat intelligence.
  - Interactive tools for self-assessment and risk mitigation.
  - By combining a robust RSS feed aggregation system with an intuitive user interface, we aim to empower individuals with the knowledge and tools necessary to protect themselves in the digital landscape.

# Live Feeds
The dashboard fetches current stories from Dark Reading, NCSC UK, ICO, Hacker News, and SecurityWeek, and current episodes from CyberWire Daily and Darknet Diaries. Feeds refresh on page load and every 15 minutes; the news and podcast sections also have manual refresh controls. RSS feeds are parsed through rss2json with public CORS-proxy fallbacks for browser access, while Hacker News uses its Algolia API. ICO items are sourced through a Google News RSS search scoped to the ICO's official news pages because a direct official RSS feed is not currently configured; this feed is fetched directly first, then uses the shared fallbacks.

Stories and episode notes are checked against keywords for ATT&CK techniques included in the dashboard taxonomy. These are automated candidate mappings, not verified attribution; review the linked source before using them in analysis. Feed availability depends on the source sites and the third-party parsing/proxy services.

# Contributing
[Saeed Ahmed](https://www.linkedin.com/in/saeedahmed40/)
