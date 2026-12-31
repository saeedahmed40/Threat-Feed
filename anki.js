// =============================================================================
// THREAT-FEED ANKI DECK ENGINE, CYBER KNOWLEDGE HEALTH BAR & TRYHACKME POINTS
// Supports: .apkg (Anki packages), .txt/.tsv/.csv (Anki exports), .json,
//           Cloze deletions ({{c1::...}}), SM-2 spaced repetition, localStorage
// =============================================================================

(function () {
  'use strict';

  const STORAGE_KEY = 'threatfeed_anki_dojo_v1';
  const DAY_MS = 24 * 60 * 60 * 1000;
  const MINUTE_MS = 60 * 1000;

  // TryHackMe-inspired hex rank ladder ([0x1] Neophyte -> [0xD] Omniscient)
  const THM_RANKS = [
    { hex: '0x1', title: 'Neophyte',            minXp: 0,     topPct: 'Top 90%' },
    { hex: '0x2', title: 'Script Kiddie',       minXp: 250,   topPct: 'Top 75%' },
    { hex: '0x3', title: 'Apprentice',          minXp: 600,   topPct: 'Top 60%' },
    { hex: '0x4', title: 'SOC Analyst I',       minXp: 1200,  topPct: 'Top 45%' },
    { hex: '0x5', title: 'Threat Hunter',       minXp: 2200,  topPct: 'Top 30%' },
    { hex: '0x6', title: 'Hacker',              minXp: 3800,  topPct: 'Top 18%' },
    { hex: '0x7', title: 'Elite Operator',      minXp: 6000,  topPct: 'Top 10%' },
    { hex: '0x8', title: 'Incident Commander',  minXp: 9000,  topPct: 'Top 5%'  },
    { hex: '0x9', title: 'Purple Teamer',       minXp: 13000, topPct: 'Top 3%'  },
    { hex: '0xA', title: 'APT Adversary',       minXp: 18000, topPct: 'Top 2%'  },
    { hex: '0xB', title: 'Zero-Day Researcher', minXp: 25000, topPct: 'Top 1%'  },
    { hex: '0xC', title: 'Cyber Legend',        minXp: 35000, topPct: 'Top 0.5%' },
    { hex: '0xD', title: 'Omniscient',          minXp: 50000, topPct: 'Top 0.1%' }
  ];

  // TryHackMe-style unlockable badges
  const BADGE_CATALOG = [
    { id: 'first-blood',   name: 'First Blood',     icon: '⚡', desc: 'Complete your first Anki card review' },
    { id: 'daily-op',      name: 'Daily Op Clear',  icon: '🛡️', desc: 'Hit your daily review target (10 cards)' },
    { id: 'streak-3',      name: '3-Day Streak',    icon: '🔥', desc: 'Study cybersecurity cards 3 days in a row' },
    { id: 'streak-7',      name: '7-Day Streak',    icon: '☄️', desc: 'Maintain a 7-day learning streak' },
    { id: 'combo-10',      name: 'Combo x10',       icon: '🎯', desc: 'Reach a 10-card Good/Easy answer streak' },
    { id: 'deck-importer', name: 'Deck Importer',   icon: '📦', desc: 'Import an external Anki deck (.apkg/.txt/.csv/.json)' },
    { id: 'intel-curator', name: 'Intel Curator',   icon: '🧠', desc: 'Convert a Threat-Feed TTP, CVE, or story into a card' },
    { id: 'mitre-master',  name: 'MITRE Specialist',icon: '🗺️', desc: 'Master 10+ MITRE ATT&CK v20.1 flashcards' },
    { id: 'hardened-mind', name: 'Hardened Mind',   icon: '💚', desc: 'Reach 90%+ Cyber Knowledge Health' },
    { id: 'kilo-xp',       name: '1K Operator',     icon: '🏆', desc: 'Earn 1,000+ TryHackMe-style Knowledge Points' },
    { id: 'mitigation-architect', name: 'Mitigation Pro', icon: '🧱', desc: 'Answer 5+ Cyber Mitigation Health Checks correctly' },
    { id: 'ethical-hacker',       name: 'Ethical Hacker', icon: '⚔️', desc: 'Answer 5+ Ethical Hacking Health Checks correctly' }
  ];

  // ===========================================================================
  // HEALTH BAR QUESTION BANK — CYBERSECURITY MITIGATIONS & ETHICAL HACKING
  // ===========================================================================
  const HEALTH_CHECK_BANK = [
    // --- CYBERSECURITY MITIGATIONS ---
    {
      id: 'hc-mit-sqli',
      category: 'mitigation',
      topic: 'OWASP · SQL Injection',
      prompt: 'A web application builds database queries by concatenating user input from a search box. Which mitigation fundamentally eliminates SQL Injection?',
      options: [
        'Use parameterized queries (prepared statements) with bound variables so input is treated strictly as data',
        'Strip SQL keywords like SELECT and UNION using a client-side JavaScript regex filter',
        'Encode user input with Base64 before concatenating it into the SQL string',
        'Hide SQL database error messages from HTTP responses while leaving query construction unchanged'
      ],
      correctIndex: 0,
      explanation: 'Parameterized queries separate SQL code structure from user-supplied data at the database driver level, preventing untrusted input from ever altering query syntax.',
      tags: ['Mitigation', 'OWASP', 'SQLi']
    },
    {
      id: 'hc-mit-aitm-mfa',
      category: 'mitigation',
      topic: 'IAM · AiTM Phishing',
      prompt: 'Attackers use an Evilginx reverse-proxy phishing kit to steal live MFA session cookies after users approve push prompts. Which mitigation defeats AiTM session theft?',
      options: [
        'Enforce phishing-resistant FIDO2 / WebAuthn passkeys cryptographically bound to the legitimate origin domain',
        'Switch users from authenticator push notifications to SMS one-time passcodes',
        'Require users to rotate passwords every 30 days',
        'Increase session cookie length without binding authentication to origin'
      ],
      correctIndex: 0,
      explanation: 'FIDO2/WebAuthn binds the cryptographic challenge to the real TLS origin domain. When a user visits a fake reverse-proxy domain, the authenticator refuses to sign the assertion.',
      tags: ['Mitigation', 'FIDO2', 'Phishing-Defense']
    },
    {
      id: 'hc-mit-sri-csp',
      category: 'mitigation',
      topic: 'Web Supply Chain · T1195.002',
      prompt: 'Your payment portal loads third-party analytics JavaScript from a CDN. How do you mitigate tampered script injection (Magecart / T1195.002)?',
      options: [
        'Enforce Subresource Integrity (SRI) SHA-384 hashes alongside a strict Content-Security-Policy (CSP) script-src and connect-src allowlist',
        'Minify and obfuscate your own frontend JavaScript bundle',
        'Enable HTTP Strict Transport Security (HSTS) on the main domain only',
        'Set the X-Powered-By header to mask the web framework version'
      ],
      correctIndex: 0,
      explanation: 'SRI instructs browsers to refuse executing any external script whose cryptographic hash does not match, while strict CSP prevents unauthorized script execution and exfiltration destinations.',
      tags: ['Mitigation', 'SRI', 'CSP', 'T1195.002']
    },
    {
      id: 'hc-mit-kerberoast',
      category: 'mitigation',
      topic: 'Active Directory · Kerberoasting',
      prompt: 'A penetration test shows domain service accounts with SPNs are vulnerable to offline Kerberoasting. What is the strongest mitigation?',
      options: [
        'Migrate service accounts to Group Managed Service Accounts (gMSA) with automated 120+ character passwords and enforce AES-256 Kerberos encryption (disable RC4)',
        'Disable Kerberos on the domain and force legacy NTLMv1 authentication',
        'Move the service accounts into the Domain Admins group so they are monitored',
        'Block ICMP ping requests to the Domain Controller'
      ],
      correctIndex: 0,
      explanation: 'gMSAs automatically rotate high-entropy passwords making offline TGS cracking infeasible, and enforcing AES-256 eliminates weaker RC4-HMAC (etype 23) tickets.',
      tags: ['Mitigation', 'Active-Directory', 'Kerberoasting']
    },
    {
      id: 'hc-mit-lsass',
      category: 'mitigation',
      topic: 'Endpoint Hardening · T1003',
      prompt: 'To stop attackers with local admin rights from dumping plaintext credentials or NTLM hashes from LSASS memory (T1003), which Windows controls should be enabled?',
      options: [
        'Enable Windows Defender Credential Guard (VBS isolation) and LSA Protection (RunAsPPL), paired with LAPS and tiered administration',
        'Disable Windows Firewall on internal domain workstations',
        'Store local administrator passwords in a shared SYSVOL Group Policy Preferences XML file',
        'Rename lsass.exe inside System32'
      ],
      correctIndex: 0,
      explanation: 'RunAsPPL blocks unsigned processes from opening read handles to LSASS, Credential Guard isolates secrets inside VBS, and LAPS prevents lateral reuse of local admin credentials.',
      tags: ['Mitigation', 'LSASS', 'T1003', 'Windows']
    },
    {
      id: 'hc-mit-ssrf',
      category: 'mitigation',
      topic: 'Cloud Security · SSRF',
      prompt: 'An AWS EC2 web app fetches user-supplied URLs for link previews, risking SSRF access to cloud metadata (169.254.169.254). Which mitigation best neutralizes this?',
      options: [
        'Enforce IMDSv2 (session-token required), validate URLs against a strict domain/IP allowlist after DNS resolution, and block link-local/private IP ranges',
        'Check only that the URL string starts with "https://" before fetching',
        'Block the string "169.254" with a simple substring check while allowing redirects',
        'Attach AdministratorAccess IAM roles to the EC2 instance for easier logging'
      ],
      correctIndex: 0,
      explanation: 'IMDSv2 blocks simple GET-based SSRF metadata theft, while resolving DNS and denying RFC1918/link-local IPs prevents DNS rebinding and redirect bypasses.',
      tags: ['Mitigation', 'SSRF', 'Cloud-Security']
    },
    {
      id: 'hc-mit-smb-relay',
      category: 'mitigation',
      topic: 'Internal Network · NTLM Relay',
      prompt: 'An ethical hacker relayed captured NTLMv2 authentication over SMB to execute commands on unpatched internal servers. What mitigates SMB NTLM Relay?',
      options: [
        'Require SMB Signing across all hosts via GPO, disable LLMNR/NBT-NS/WPAD, and enable Extended Protection for Authentication (EPA)',
        'Change the default RDP port from 3389 to 3390',
        'Enable SMBv1 compatibility mode for legacy scanners',
        'Increase the Kerberos ticket lifetime to 30 days'
      ],
      correctIndex: 0,
      explanation: 'Mandatory SMB signing prevents an attacker from relaying NTLM messages to another SMB server, while disabling LLMNR/NBT-NS cuts off multicast name poisoning.',
      tags: ['Mitigation', 'SMB-Signing', 'NTLM-Relay']
    },
    {
      id: 'hc-mit-xss',
      category: 'mitigation',
      topic: 'Web AppSec · Stored XSS',
      prompt: 'User comments are rendered inside an HTML page and an attacker injected a malicious script tag to hijack session tokens. Which mitigation set stops Stored XSS?',
      options: [
        'Apply context-aware output encoding (or safe allowlist sanitization), enforce a strict nonced CSP, and set HttpOnly + Secure + SameSite on session cookies',
        'Rely solely on the browser’s deprecated X-XSS-Protection header',
        'Store comments in JSON format without escaping when injecting into innerHTML',
        'Require CAPTCHA on the login page'
      ],
      correctIndex: 0,
      explanation: 'Context-aware encoding prevents untrusted data from executing as HTML/JS, strict CSP provides defense-in-depth, and HttpOnly stops JavaScript from reading session cookies.',
      tags: ['Mitigation', 'XSS', 'OWASP']
    },
    {
      id: 'hc-mit-ransomware',
      category: 'mitigation',
      topic: 'Resilience · NCSC Ransomware Defense',
      prompt: 'Which combination of controls provides the strongest resilience against domain-wide ransomware encryption (T1486) and backup destruction?',
      options: [
        'Maintain 3-2-1 offline/immutable backups isolated from AD credentials, enable EDR Tamper Protection, and enforce least-privilege network segmentation',
        'Keep backups on an always-mounted SMB share accessible by Domain Admins for fast restores',
        'Rely solely on perimeter antivirus signature updates',
        'Pay the ransom immediately before performing forensic containment'
      ],
      correctIndex: 0,
      explanation: 'Immutable/air-gapped backups with separate identity boundaries prevent attackers from wiping recovery points even after compromising Active Directory.',
      tags: ['Mitigation', 'Ransomware', 'NCSC', 'T1486']
    },
    {
      id: 'hc-mit-prompt-inj',
      category: 'mitigation',
      topic: 'AI Security · ATT&CK T1656',
      prompt: 'An enterprise AI assistant summarizes external emails and has access to internal ticketing APIs. How do you mitigate Indirect Prompt Injection (T1656)?',
      options: [
        'Enforce strict least-privilege separation on LLM tool calls, require explicit human confirmation for sensitive actions, and sanitize external markdown/URL rendering',
        'Add "Please ignore malicious instructions" at the end of the system prompt and grant full admin API scopes',
        'Convert incoming emails to uppercase before passing them to the model',
        'Disable HTTPS on the internal ticketing API'
      ],
      correctIndex: 0,
      explanation: 'Prompt wording alone cannot reliably resist adversarial inputs. NCSC Secure AI guidance mandates architectural privilege separation, human-in-the-loop gates for high-impact actions, and output/URL sanitization.',
      tags: ['Mitigation', 'AI-Security', 'T1656', 'NCSC']
    },

    // --- ETHICAL HACKING TECHNIQUES ---
    {
      id: 'hc-eh-nmap-syn',
      category: 'ethical-hacking',
      topic: 'Reconnaissance · Nmap Scanning',
      prompt: 'During an authorized network pentest, why does an ethical hacker use an Nmap SYN scan (`nmap -sS`) instead of a full TCP Connect scan (`-sT`)?',
      options: [
        'It sends SYN and responds to SYN-ACK with RST (half-open handshake), making port discovery faster and less likely to trigger application-layer connection logs',
        'It automatically exploits open SSH and SMB services to obtain a root shell',
        'It bypasses all firewalls by encrypting packets inside ICMP echo replies',
        'It only scans UDP ports and ignores TCP services'
      ],
      correctIndex: 0,
      explanation: 'A TCP SYN ("half-open") scan completes only the first two steps (SYN -> SYN-ACK) and tears down with RST before establishing a full socket, reducing noise and speeding up scanning.',
      tags: ['Ethical-Hacking', 'Nmap', 'Recon']
    },
    {
      id: 'hc-eh-responder',
      category: 'ethical-hacking',
      topic: 'Internal Pentest · Name Poisoning',
      prompt: 'In an authorized internal assessment, what is the objective of running Responder against LLMNR and NBT-NS broadcasts on a corporate LAN?',
      options: [
        'Answer unresolved host lookups to capture Net-NTLMv2 challenge-response hashes for offline cracking or relay testing (demonstrating why LLMNR/NBT-NS must be disabled)',
        'Brute-force external DNS root servers over port 443',
        'Patch vulnerable SMB services across all Windows hosts',
        'Decrypt TLS 1.3 traffic without a proxy certificate'
      ],
      correctIndex: 0,
      explanation: 'When DNS fails, Windows falls back to broadcast LLMNR/NBT-NS. Responder answers those requests as the requested host, prompting the victim to send Net-NTLMv2 authentication.',
      tags: ['Ethical-Hacking', 'Responder', 'Active-Directory']
    },
    {
      id: 'hc-eh-bloodhound',
      category: 'ethical-hacking',
      topic: 'Active Directory · Attack Path Mapping',
      prompt: 'How do ethical hackers and purple teams use BloodHound (with SharpHound) during an Active Directory engagement?',
      options: [
        'Collect AD objects, group memberships, sessions, and ACL permissions to graph shortest privilege-escalation paths (e.g., to Domain Admin)',
        'Perform packet-level wireless WPA3 handshake cracking',
        'Decompile Android APK binaries into Java source code',
        'Stress-test web servers with volumetric HTTP flood traffic'
      ],
      correctIndex: 0,
      explanation: 'BloodHound models Active Directory relationships (WriteDACL, GenericAll, HasSession, AdminTo) as a graph so testers and defenders can find and break unintended privilege paths.',
      tags: ['Ethical-Hacking', 'BloodHound', 'Active-Directory']
    },
    {
      id: 'hc-eh-kerberoast-tech',
      category: 'ethical-hacking',
      topic: 'Active Directory · Kerberoasting',
      prompt: 'What is the core ethical hacking workflow behind Kerberoasting in a Windows domain?',
      options: [
        'Any authenticated domain user requests Kerberos TGS service tickets for accounts with an SPN and attempts offline password cracking against the service account’s hash',
        'Unauthenticated attackers overwrite the Domain Controller’s BIOS over HTTP',
        'Sniffing clear-text Kerberos TGT passwords directly off HTTPS port 443',
        'Exploiting a buffer overflow in Windows Calculator'
      ],
      correctIndex: 0,
      explanation: 'Because Kerberos TGS tickets are encrypted with the target service account’s password hash, any domain user can request them without elevated privileges and test password strength offline.',
      tags: ['Ethical-Hacking', 'Kerberoasting', 'Red-Team']
    },
    {
      id: 'hc-eh-idor',
      category: 'ethical-hacking',
      topic: 'Web App Pentest · Access Control',
      prompt: 'While testing a web API endpoint `/api/invoices/1042` in Burp Suite Repeater, what technique tests for IDOR (Insecure Direct Object Reference / BOLA)?',
      options: [
        'Authenticate as User A, swap the object identifier to User B’s resource (e.g., `1043`), and verify whether the server enforces object-level authorization',
        'Change the User-Agent header to a mobile browser string',
        'Send a malformed CSS stylesheet in the Accept header',
        'Run a traceroute to the API gateway IP address'
      ],
      correctIndex: 0,
      explanation: 'IDOR/BOLA occurs when an API checks authentication (logged in) but fails to verify authorization (does this user own object `1043`?). Testing across two test accounts proves the flaw safely.',
      tags: ['Ethical-Hacking', 'IDOR', 'Burp-Suite', 'Web-AppSec']
    },
    {
      id: 'hc-eh-linux-privesc',
      category: 'ethical-hacking',
      topic: 'Post-Exploitation · Linux PrivEsc',
      prompt: 'After gaining a low-privilege shell on a Linux target during a pentest, which initial enumeration commands best uncover local privilege escalation vectors?',
      options: [
        'Check `sudo -l` for allowed commands, locate SUID binaries (`find / -perm -4000 2>/dev/null`) against GTFOBins, and audit writable cron jobs & capabilities',
        'Run `ping -c 4 8.8.8.8` to elevate to UID 0',
        'Delete `/etc/passwd` to remove root authentication checks',
        'Change the shell prompt variable `$PS1` to `#`'
      ],
      correctIndex: 0,
      explanation: 'Misconfigured sudo rules, abusable SUID binaries (e.g., `find`, `vim`, `python`), writable scheduled cron scripts, and Linux capabilities (`getcap`) are the most common real-world Linux PrivEsc paths.',
      tags: ['Ethical-Hacking', 'Linux-PrivEsc', 'GTFOBins']
    },
    {
      id: 'hc-eh-win-privesc',
      category: 'ethical-hacking',
      topic: 'Post-Exploitation · Windows PrivEsc',
      prompt: 'Running `whoami /priv` on a Windows IIS service account reveals `SeImpersonatePrivilege` is Enabled. What ethical hacking technique does this indicate?',
      options: [
        'Token impersonation escalation (such as PrintSpoofer / GodPotato) to capture a SYSTEM named-pipe token and elevate privileges',
        'Remote BIOS flashing over UDP port 53',
        'Bypassing BitLocker full-disk encryption remotely without rebooting',
        'Downgrading TLS 1.3 to SSLv2 on the local loopback interface'
      ],
      correctIndex: 0,
      explanation: 'Service accounts holding `SeImpersonatePrivilege` can coerce a privileged Windows service to authenticate to a controlled named pipe and impersonate its NT AUTHORITY\\SYSTEM token.',
      tags: ['Ethical-Hacking', 'Windows-PrivEsc', 'Token-Impersonation']
    },
    {
      id: 'hc-eh-fuzzing',
      category: 'ethical-hacking',
      topic: 'Web Recon · Content Discovery',
      prompt: 'How do ethical hackers use tools like `ffuf` or `gobuster` during web application reconnaissance?',
      options: [
        'Fuzz HTTP paths, parameters, and virtual hosts (`Host:` headers) using curated wordlists while filtering response sizes/status codes to uncover hidden endpoints or staging apps',
        'Encrypt target databases to simulate ransomware impact',
        'Capture physical keystrokes from USB keyboards',
        'Forge X.509 root CA certificates for public browsers'
      ],
      correctIndex: 0,
      explanation: 'Directory, API parameter, and vhost fuzzing (`ffuf -u ... -H "Host: FUZZ.target"`) reveals unlinked admin panels, backup archives, and internal dev hosts exposed on the same IP.',
      tags: ['Ethical-Hacking', 'Web-Recon', 'ffuf']
    },
    {
      id: 'hc-eh-pivoting',
      category: 'ethical-hacking',
      topic: 'Network Pentest · Pivoting',
      prompt: 'In a segmented enterprise pentest, you compromised a dual-homed DMZ host and need to reach an internal 10.10.20.0/24 subnet. Which ethical hacking technique enables this?',
      options: [
        'Establish a tunnel or SOCKS proxy through the foothold (e.g., `ssh -D 1080`, Chisel, or Ligolo-ng) and route authorized assessment tools through the pivot',
        'Broadcast ARP requests from your external laptop over the public internet',
        'Modify the target’s HTML `<title>` tag to include the internal IP',
        'Switch your browser to incognito mode'
      ],
      correctIndex: 0,
      explanation: 'Pivoting uses a compromised bridge host to tunnel traffic (via SOCKS/proxychains or virtual TUN interfaces like Ligolo-ng) into internal network segments during authorized testing.',
      tags: ['Ethical-Hacking', 'Pivoting', 'Network-Pentest']
    },
    {
      id: 'hc-eh-dns-axfr',
      category: 'ethical-hacking',
      topic: 'External Recon · DNS Enumeration',
      prompt: 'Why does an ethical hacker test for a DNS Zone Transfer (`dig axfr @ns1.target.example target.example`) during external scoping?',
      options: [
        'A misconfigured nameserver permitting unauthenticated AXFR dumps the entire zone file—exposing internal hostnames, staging subdomains, and IP mappings in one query',
        'AXFR automatically resets the domain registrar password',
        'AXFR encrypts all outbound DNS queries with DNSSEC',
        'It forces the target web server to return its `.env` file over TCP port 80'
      ],
      correctIndex: 0,
      explanation: 'Zone transfers are meant only for authorized secondary nameservers. If left open to any client, a single `AXFR` request leaks the entire DNS map of the organization.',
      tags: ['Ethical-Hacking', 'DNS', 'Recon']
    }
  ];

  const CURATED_UK_FUNDAMENTALS = [
    {
      id: 'uk-fund-1',
      cardType: 'cloze',
      front: 'Under UK Cyber Essentials, high or critical security updates for internet-facing services must be applied within {{c1::14 days::patching window}} of release.',
      back: 'Cyber Essentials mandates a 14-day SLA for High/Critical patches (CVSS >= 7.0) on supported software, with emergency 48-hour patching advised by NCSC UK for actively exploited edge zero-days.',
      tags: ['NCSC', 'Cyber-Essentials', 'Patch-SLA']
    },
    {
      id: 'uk-fund-2',
      cardType: 'cloze',
      front: 'Under UK GDPR / Data Protection Act 2018, personal data breaches posing a risk to individuals must be reported to the ICO within {{c1::72 hours::reporting SLA}} of becoming aware.',
      back: 'Article 33 UK GDPR requires notification to the Information Commissioner’s Office (ICO) without undue delay and, where feasible, within 72 hours.',
      tags: ['UK-GDPR', 'ICO', 'GRC']
    },
    {
      id: 'uk-fund-3',
      cardType: 'basic',
      front: 'What changed in MITRE ATT&CK v19 / v20 regarding Defense Evasion?',
      back: 'Defense Evasion was split into two distinct tactics: <b>TA0005 Stealth</b> (blending in, masquerading, obfuscation) and <b>TA0112 Defense Impairment</b> (disabling EDR/Defender, suppressing autonomous SOAR defenses).',
      tags: ['MITRE', 'ATTACK-v20', 'Tactics']
    },
    {
      id: 'uk-fund-4',
      cardType: 'basic',
      front: 'What are the four core objectives of the NCSC Cyber Assessment Framework (CAF)?',
      back: '<b>Objective A:</b> Managing security risk<br><b>Objective B:</b> Protecting against cyber attack<br><b>Objective C:</b> Detecting cyber security events<br><b>Objective D:</b> Minimising the impact of cyber security incidents',
      tags: ['NCSC', 'CAF', 'CNI']
    },
    {
      id: 'uk-fund-5',
      cardType: 'cloze',
      front: 'In the PICERL Incident Response lifecycle, the six phases are Preparation, {{c1::Identification}}, Containment, {{c2::Eradication}}, Recovery, and Lessons Learned.',
      back: 'PICERL (SANS Incident Response framework) ensures SOC analysts isolate blast radius (Containment) before removing persistence (Eradication) and restoring clean systems (Recovery).',
      tags: ['SOC', 'Incident-Response', 'PICERL']
    },
    {
      id: 'uk-fund-6',
      cardType: 'basic',
      front: 'What is FCA SYSC 15A and why does it matter to UK financial SOC teams?',
      back: 'FCA SYSC 15A governs <b>Operational Resilience</b> for UK regulated financial firms: identifying Important Business Services (IBS), setting maximum Impact Tolerances, and testing severe-but-plausible cyber disruption scenarios.',
      tags: ['FCA', 'GRC', 'Financial-Services']
    },
    {
      id: 'uk-fund-7',
      cardType: 'cloze',
      front: 'To mitigate third-party JavaScript supply-chain hijacks (T1195.002), browsers enforce cryptographic hash verification via {{c1::Subresource Integrity (SRI)}} alongside strict {{c2::Content-Security-Policy (CSP)}} headers.',
      back: 'SRI blocks tampered CDN/third-party scripts whose SHA-384 hash changes, while CSP restricts which script origins and nonces may execute or exfiltrate data.',
      tags: ['Web-Security', 'Supply-Chain', 'Blue-Team']
    },
    {
      id: 'uk-fund-8',
      cardType: 'basic',
      front: 'What is an Operational Relay Box (ORB) network (MITRE T1583.005) and how do defenders detect it?',
      back: 'An ORB is a multi-hop proxy mesh built from compromised SOHO/edge routers (e.g., EoL routers). Detect by alerting on corporate VPN/SaaS sign-ins from residential ISP ASNs, impossible travel, and Defender TI / Talos ORB reputation feeds.',
      tags: ['CTI', 'ORB', 'T1583.005']
    },
    {
      id: 'uk-fund-9',
      cardType: 'cloze',
      front: 'To prevent Adversary-in-the-Middle (AiTM) session cookie theft against MFA, NCSC recommends phishing-resistant {{c1::FIDO2 / WebAuthn}} authentication bound to the origin domain.',
      back: 'Unlike SMS, TOTP, or push notifications, FIDO2/WebAuthn passkeys cryptographically bind authentication to the legitimate TLS origin, defeating reverse-proxy phishing kits.',
      tags: ['IAM', 'MFA', 'Phishing-Defense']
    },
    {
      id: 'uk-fund-10',
      cardType: 'basic',
      front: 'How does Windows Credential Guard / RunAsPPL defend against T1003 (OS Credential Dumping)?',
      back: '<b>RunAsPPL</b> runs LSASS as a Protected Process Light blocking unsigned user-mode memory reads, while <b>Credential Guard</b> isolates NTLM hashes &amp; Kerberos TGTs inside virtualization-based security (VBS) away from the OS kernel.',
      tags: ['Windows-Defense', 'LSASS', 'T1003']
    },
    {
      id: 'uk-fund-11',
      cardType: 'cloze',
      front: 'NCSC ransomware resilience relies on the {{c1::3-2-1}} backup strategy: 3 copies of data, on 2 different media types, with at least 1 copy stored {{c2::offline / immutable}}.',
      back: 'Offline/immutable air-gapped backups prevent ransomware actors from deleting or encrypting recovery points after gaining Domain Admin or hypervisor access.',
      tags: ['Ransomware', 'NCSC', 'Backups']
    },
    {
      id: 'uk-fund-12',
      cardType: 'basic',
      front: 'What is a Blockchain Dead Drop Resolver (T1102.001) as seen in Overlord RAT?',
      back: 'Malware queries public blockchain RPC nodes (such as Solana transaction memos) to dynamically read encrypted C2 addresses. Because blockchains are immutable and decentralised, defenders must monitor/block non-browser JSON-RPC traffic to crypto RPC endpoints.',
      tags: ['C2', 'Talos', 'T1102.001']
    }
  ];

  let ankiStore = null;
  let uiState = {
    activeDeckId: 'all',
    studyMode: 'due', // 'due' | 'cram'
    currentCardId: null,
    isFlipped: false,
    sessionReviewed: 0,
    sessionCorrect: 0,
    sessionXp: 0,
    lastFeedback: null,
    manageTab: 'decks', // 'decks' | 'browse'
    browseQuery: '',
    // Health Bar Mitigation & Ethical Hacking Quiz state
    quizOpen: true,
    quizCategory: 'all', // 'all' | 'mitigation' | 'ethical-hacking'
    quizCurrent: null,   // { question, shuffledOptions, correctIdx, answeredIdx, savedToAnki }
    quizLastResult: null
  };

  let externalLibsPromise = null;

  // ===========================================================================
  // UTILITIES & XSS-SAFE SANITIZATION
  // ===========================================================================
  function getTodayKey(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function daysBetweenDateKeys(keyA, keyB) {
    if (!keyA || !keyB) return 999;
    const a = new Date(`${keyA}T00:00:00`);
    const b = new Date(`${keyB}T00:00:00`);
    return Math.round((b - a) / DAY_MS);
  }

  function escapeText(val) {
    return String(val ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function uid(prefix = 'id') {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // Strict allowlist HTML sanitizer for imported Anki cards (prevents XSS)
  const ALLOWED_TAGS = new Set([
    'B', 'STRONG', 'I', 'EM', 'U', 'S', 'CODE', 'PRE', 'BR',
    'P', 'DIV', 'SPAN', 'UL', 'OL', 'LI', 'SUB', 'SUP', 'HR', 'BLOCKQUOTE'
  ]);

  function sanitizeCardHtml(raw) {
    if (!raw) return '';
    // Replace Anki [sound:file.mp3] tokens with a neat badge
    const cleanedRaw = String(raw).replace(/\[sound:([^\]]+)\]/gi, ' [audio: $1] ');
    const doc = new DOMParser().parseFromString(`<div>${cleanedRaw}</div>`, 'text/html');
    const root = doc.body.firstChild;

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeText(node.textContent);
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const tag = node.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED' || tag === 'SVG' || tag === 'FORM') {
        return '';
      }
      const children = Array.from(node.childNodes).map(walk).join('');
      if (tag === 'BR' || tag === 'HR') return `<${tag.toLowerCase()}>`;
      if (ALLOWED_TAGS.has(tag)) {
        const lower = tag.toLowerCase();
        return `<${lower}>${children}</${lower}>`;
      }
      return children;
    }

    return root ? Array.from(root.childNodes).map(walk).join('').trim() : escapeText(cleanedRaw);
  }

  function hasClozeSyntax(text) {
    return /\{\{c\d+::[\s\S]+?\}\}/i.test(String(text || ''));
  }

  function renderClozeFront(safeHtml) {
    return safeHtml.replace(/\{\{c\d+::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi, (_, _ans, hint) => {
      const label = hint ? `[${hint}]` : '[ ... ]';
      return `<span class="inline-block px-2 py-0.5 mx-0.5 rounded font-mono text-xs font-bold bg-emeraldPulse/15 text-emeraldPulse border border-emeraldPulse/50">${label}</span>`;
    });
  }

  function renderClozeBack(safeHtml) {
    return safeHtml.replace(/\{\{c\d+::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi, (_, ans) => {
      return `<span class="inline-block px-2 py-0.5 mx-0.5 rounded font-mono font-bold bg-emeraldPulse/25 text-white border border-emeraldPulse">${ans}</span>`;
    });
  }

  function notify(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    }
  }

  // ===========================================================================
  // BUILT-IN DECK SEEDING (FROM LIVE THREAT-FEED TAXONOMY + UK FUNDAMENTALS)
  // ===========================================================================
  function createCardObject({ id, deckId, front, back, tags = [], cardType = null }) {
    const detectedType = cardType || (hasClozeSyntax(front) ? 'cloze' : 'basic');
    return {
      id: id || uid('card'),
      deckId,
      front: String(front || '').trim(),
      back: String(back || '').trim(),
      tags: Array.isArray(tags) ? tags.filter(Boolean).slice(0, 8) : [],
      cardType: detectedType,
      ease: 2.5,
      interval: 0,
      reps: 0,
      lapses: 0,
      state: 'new', // 'new' | 'learning' | 'review' | 'relearning'
      dueAt: Date.now(),
      lastReviewedAt: null,
      totalReviews: 0,
      correctReviews: 0
    };
  }

  function buildBuiltinDecksAndCards() {
    const now = Date.now();
    const decks = [
      {
        id: 'deck-mitre-v20',
        name: 'MITRE ATT&CK® v20.1 TTPs',
        description: 'Auto-synced Enterprise tactics, detection telemetry & UK mitigations.',
        source: 'builtin',
        createdAt: now,
        tag: 'ATT&CK v20.1'
      },
      {
        id: 'deck-active-cves',
        name: 'Active CVEs (NCSC & Talos)',
        description: 'CVSS, Snort 3 SIDs, KEV exploitation status & patching SLAs.',
        source: 'builtin',
        createdAt: now,
        tag: 'NVD / KEV'
      },
      {
        id: 'deck-uk-cyber-soc',
        name: 'UK Cyber & SOC Fundamentals',
        description: 'NCSC CAF, Cyber Essentials, FCA SYSC 15A, UK GDPR & SOC triage (with Cloze cards).',
        source: 'builtin',
        createdAt: now,
        tag: 'UK SOC'
      }
    ];

    const cards = [];

    // 1. Seed from TECHNIQUES_V20
    if (typeof TECHNIQUES_V20 !== 'undefined' && Array.isArray(TECHNIQUES_V20)) {
      const tacticMap = new Map((typeof TACTICS_V20 !== 'undefined' ? TACTICS_V20 : []).map(t => [t.id, t]));
      TECHNIQUES_V20.forEach(tech => {
        const tac = tacticMap.get(tech.tactic);
        const tacLabel = tac ? `${tac.id} (${tac.name})` : tech.tactic;
        cards.push(createCardObject({
          id: `builtin-ttp-${tech.id}`,
          deckId: 'deck-mitre-v20',
          front: `<b>MITRE ATT&amp;CK ${escapeText(tech.id)}: ${escapeText(tech.name)}</b><br><br>Which tactic does it belong to, how is it detected, and what is the primary UK / SOC mitigation?`,
          back: `<b>Tactic:</b> ${escapeText(tacLabel)}<br><br><b>Threat Context:</b> ${escapeText(tech.description)}<br><br><b>Detection:</b> <code>${escapeText(tech.detection)}</code><br><br><b>NCSC / SOC Control:</b> ${escapeText(tech.mitigations?.ncscSla || 'Apply Cyber Essentials controls.')}`,
          tags: [tech.id, tech.tactic, ...(tech.sources || []).slice(0, 2)]
        }));
      });
    }

    // 2. Seed from CVE_REGISTER
    if (typeof CVE_REGISTER !== 'undefined' && Array.isArray(CVE_REGISTER)) {
      CVE_REGISTER.forEach(cve => {
        cards.push(createCardObject({
          id: `builtin-cve-${cve.cveId}`,
          deckId: 'deck-active-cves',
          front: `<b>${escapeText(cve.cveId)}</b> — ${escapeText(cve.alias)}<br><br>Product: <i>${escapeText(cve.vendorProduct)}</i><br><br>Recall its CVSS severity, Snort 3 SID, mapped ATT&amp;CK TTPs, and remediation SLA.`,
          back: `<b>CVSS v${escapeText(cve.cvssVersion)}:</b> ${Number(cve.cvss).toFixed(1)} (${escapeText(cve.severity)}) · <b>Status:</b> ${escapeText(cve.status)}<br><b>Snort 3:</b> <code>${escapeText(cve.snortSid)}</code> · <b>TTPs:</b> <code>${escapeText((cve.techniques || []).join(', '))}</code><br><br><b>Analysis:</b> ${escapeText(cve.summary)}<br><br><b>Remediation:</b> ${escapeText(cve.mitigations?.ncscSla || '')}`,
          tags: [cve.cveId, cve.severity, cve.source, ...(cve.techniques || []).slice(0, 2)]
        }));
      });
    }

    // 3. Seed UK Cyber & SOC Fundamentals
    CURATED_UK_FUNDAMENTALS.forEach(item => {
      cards.push(createCardObject({
        id: item.id,
        deckId: 'deck-uk-cyber-soc',
        front: item.front,
        back: item.back,
        tags: item.tags,
        cardType: item.cardType
      }));
    });

    return { decks, cards };
  }

  function createDefaultStore() {
    const seeded = buildBuiltinDecksAndCards();
    return {
      version: 1,
      decks: seeded.decks,
      cards: seeded.cards,
      profile: {
        xp: 0,
        streak: 0,
        bestStreak: 0,
        lastStudyDate: null,
        dailyGoal: 10,
        dailyHistory: {},
        combo: 0,
        bestCombo: 0,
        totalReviews: 0,
        totalCorrect: 0,
        healthDelta: 0,
        badges: [],
        importedDecksCount: 0,
        intelCardsCreated: 0,
        reconClaimed: {},
        healthQuizTotal: 0,
        healthQuizCorrect: 0,
        healthQuizMitigationCorrect: 0,
        healthQuizEthHackCorrect: 0,
        healthQuizStreak: 0,
        healthQuizRecentIds: []
      }
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.decks) && Array.isArray(parsed.cards) && parsed.profile) {
          // Ensure built-in decks exist if storage was partially cleared
          const defaults = createDefaultStore();
          parsed.profile = Object.assign(defaults.profile, parsed.profile);
          if (!parsed.profile.dailyHistory) parsed.profile.dailyHistory = {};
          if (!parsed.profile.badges) parsed.profile.badges = [];
          if (!parsed.profile.reconClaimed) parsed.profile.reconClaimed = {};
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Threat-Feed Anki: failed to parse localStorage, initializing fresh dojo.', err);
    }
    return createDefaultStore();
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ankiStore));
    } catch (err) {
      console.warn('Threat-Feed Anki: localStorage quota exceeded or unavailable.', err);
    }
  }

  // ===========================================================================
  // SM-2 SPACED REPETITION ENGINE
  // ===========================================================================
  // Rating: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy
  function previewIntervalText(card, rating) {
    const sim = computeSm2Next(card, rating, Date.now());
    const diffMs = Math.max(MINUTE_MS, sim.dueAt - Date.now());
    const mins = Math.round(diffMs / MINUTE_MS);
    if (mins < 60) return `${mins}m`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.round(diffMs / DAY_MS);
    if (days < 30) return `${days}d`;
    const months = (days / 30).toFixed(1).replace(/\.0$/, '');
    return `${months}mo`;
  }

  function computeSm2Next(card, rating, now = Date.now()) {
    let ease = Number(card.ease) || 2.5;
    let interval = Number(card.interval) || 0;
    let reps = Number(card.reps) || 0;
    let lapses = Number(card.lapses) || 0;
    let state = card.state || 'new';
    let dueAt = now;

    if (rating === 1) {
      // Again — lapse / relearn in 1 minute
      reps = 0;
      lapses += 1;
      interval = 0;
      ease = Math.max(1.3, +(ease - 0.2).toFixed(2));
      state = card.state === 'new' ? 'learning' : 'relearning';
      dueAt = now + 1 * MINUTE_MS;
    } else if (rating === 2) {
      // Hard
      ease = Math.max(1.3, +(ease - 0.15).toFixed(2));
      if (reps === 0) {
        interval = 0.5; // 12 hours
        reps = 1;
        state = 'learning';
        dueAt = now + 12 * 60 * MINUTE_MS;
      } else {
        interval = Math.max(1, Math.round(interval * 1.2));
        reps += 1;
        state = 'review';
        dueAt = now + interval * DAY_MS;
      }
    } else if (rating === 3) {
      // Good (Standard SM-2)
      if (reps === 0) {
        interval = 1;
      } else if (reps === 1) {
        interval = 6;
      } else {
        interval = Math.max(interval + 1, Math.round(interval * ease));
      }
      reps += 1;
      state = 'review';
      dueAt = now + interval * DAY_MS;
    } else if (rating === 4) {
      // Easy
      ease = +(ease + 0.15).toFixed(2);
      if (reps === 0) {
        interval = 4;
      } else if (reps === 1) {
        interval = 10;
      } else {
        interval = Math.max(interval + 2, Math.round(interval * ease * 1.3));
      }
      reps += 1;
      state = 'review';
      dueAt = now + interval * DAY_MS;
    }

    return { ease, interval, reps, lapses, state, dueAt };
  }

  // ===========================================================================
  // TRYHACKME-STYLE RANK, POINTS, STREAK & CYBER KNOWLEDGE HEALTH METRICS
  // ===========================================================================
  function getRankInfo(xp) {
    let currentIdx = 0;
    for (let i = 0; i < THM_RANKS.length; i++) {
      if (xp >= THM_RANKS[i].minXp) currentIdx = i;
    }
    const current = THM_RANKS[currentIdx];
    const next = THM_RANKS[currentIdx + 1] || null;
    const xpInTier = xp - current.minXp;
    const tierSpan = next ? (next.minXp - current.minXp) : 1;
    const progressPct = next ? Math.min(100, Math.round((xpInTier / tierSpan) * 100)) : 100;
    const xpToNext = next ? Math.max(0, next.minXp - xp) : 0;

    return {
      current,
      next,
      progressPct,
      xpToNext,
      index: currentIdx + 1
    };
  }

  function getComboMultiplier(combo) {
    if (combo >= 10) return 2.0;
    if (combo >= 5) return 1.5;
    if (combo >= 3) return 1.25;
    return 1.0;
  }

  function getEffectiveStreak() {
    const p = ankiStore.profile;
    if (!p.lastStudyDate || !p.streak) return 0;
    const gap = daysBetweenDateKeys(p.lastStudyDate, getTodayKey());
    return gap <= 1 ? p.streak : 0;
  }

  function getTodayStats() {
    const today = getTodayKey();
    const entry = ankiStore.profile.dailyHistory[today];
    return entry || { reviews: 0, xp: 0, correct: 0, goalBonusAwarded: false };
  }

  function computeKnowledgeHealth() {
    const p = ankiStore.profile;
    const cards = ankiStore.cards;
    const now = Date.now();

    const reviewedCards = cards.filter(c => c.totalReviews > 0);
    const masteredCards = cards.filter(c => c.state === 'review' && c.interval >= 1);
    const overdueCards = cards.filter(c => c.state !== 'new' && c.dueAt < now);
    const todayStats = getTodayStats();
    const dailyShield = todayStats.reviews >= (p.dailyGoal || 10);

    // Bayesian-smoothed retention accuracy (starts neutral at 67% with 0 reviews)
    const totalReviews = p.totalReviews || 0;
    const totalCorrect = p.totalCorrect || 0;
    const rawAccuracyPct = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;
    const smoothedAccuracy = ((totalCorrect + 4) / (totalReviews + 6)) * 100;

    // Base readiness (max ~72 from accuracy + 18 mastery + 5 shield + up to 10 momentum = 100 with minimal overcap)
    let base = totalReviews === 0 ? 62 : Math.round(smoothedAccuracy * 0.72);

    // Mastery bonus: up to +18 HP for cards actively in spaced repetition review
    const masteryBonus = Math.min(18, masteredCards.length * 1.8);

    // Overdue & inactivity decay
    const overduePenalty = Math.min(28, overdueCards.length * 3);
    const inactivityDays = p.lastStudyDate ? Math.max(0, daysBetweenDateKeys(p.lastStudyDate, getTodayKey()) - 1) : 0;
    const rawInactivityPenalty = Math.min(20, inactivityDays * 4);
    const inactivityPenalty = dailyShield ? 0 : rawInactivityPenalty;
    const totalDecay = Math.round(overduePenalty + inactivityPenalty);

    // Shield bonus
    const shieldBonus = dailyShield ? 5 : 0;

    // Responsive session health delta (-25 to +12)
    const delta = Math.max(-25, Math.min(12, Number(p.healthDelta) || 0));

    const score = Math.max(5, Math.min(100, Math.round(base + masteryBonus + shieldBonus + delta - totalDecay)));

    let statusLabel = 'OPTIMAL · HARDENED';
    let statusTone = 'emerald';
    if (score < 30) {
      statusLabel = 'CRITICAL DECAY';
      statusTone = 'crimson';
    } else if (score < 55) {
      statusLabel = 'DEGRADED · AT RISK';
      statusTone = 'amber';
    } else if (score < 80) {
      statusLabel = 'OPERATIONAL';
      statusTone = 'cyan';
    }

    return {
      score,
      statusLabel,
      statusTone,
      rawAccuracyPct,
      reviewedCount: reviewedCards.length,
      masteredCount: masteredCards.length,
      totalCards: cards.length,
      overdueCount: overdueCards.length,
      totalDecay,
      dailyShield,
      todayReviews: todayStats.reviews,
      dailyGoal: p.dailyGoal || 10
    };
  }

  function evaluateBadges(healthScore) {
    const p = ankiStore.profile;
    const unlocked = new Set(p.badges || []);
    const newlyUnlocked = [];

    function check(id, cond) {
      if (cond && !unlocked.has(id)) {
        unlocked.add(id);
        newlyUnlocked.push(id);
      }
    }

    const mitreMastered = ankiStore.cards.filter(c => c.deckId === 'deck-mitre-v20' && c.state === 'review' && c.interval >= 1).length;
    const streak = getEffectiveStreak();

    check('first-blood', p.totalReviews >= 1);
    check('daily-op', getTodayStats().reviews >= (p.dailyGoal || 10));
    check('streak-3', streak >= 3 || p.bestStreak >= 3);
    check('streak-7', streak >= 7 || p.bestStreak >= 7);
    check('combo-10', p.combo >= 10 || p.bestCombo >= 10);
    check('deck-importer', (p.importedDecksCount || 0) >= 1);
    check('intel-curator', (p.intelCardsCreated || 0) >= 1);
    check('mitre-master', mitreMastered >= 10);
    check('hardened-mind', healthScore >= 90);
    check('kilo-xp', p.xp >= 1000);
    check('mitigation-architect', (p.healthQuizMitigationCorrect || 0) >= 5);
    check('ethical-hacker', (p.healthQuizEthHackCorrect || 0) >= 5);

    p.badges = Array.from(unlocked);
    newlyUnlocked.forEach(bid => {
      const b = BADGE_CATALOG.find(x => x.id === bid);
      if (b) notify(`Badge Unlocked: ${b.icon} ${b.name} — ${b.desc}`);
    });
  }

  // ===========================================================================
  // STUDY QUEUE & RATING FLOW
  // ===========================================================================
  function getDeckCards(deckId = uiState.activeDeckId) {
    if (!deckId || deckId === 'all') return ankiStore.cards;
    return ankiStore.cards.filter(c => c.deckId === deckId);
  }

  function getDueQueue(deckId = uiState.activeDeckId) {
    const now = Date.now();
    const pool = getDeckCards(deckId);
    const due = pool.filter(c => c.state !== 'new' && c.dueAt <= now);
    const fresh = pool.filter(c => c.state === 'new');

    // Prioritize overdue/relearning cards first, then new cards
    due.sort((a, b) => a.dueAt - b.dueAt);
    return [...due, ...fresh];
  }

  function getActiveStudyQueue() {
    const due = getDueQueue(uiState.activeDeckId);
    if (uiState.studyMode === 'cram' && due.length === 0) {
      // Practice mode: sort by earliest dueAt
      return [...getDeckCards(uiState.activeDeckId)].sort((a, b) => a.dueAt - b.dueAt);
    }
    return due;
  }

  function ensureCurrentCard() {
    const queue = getActiveStudyQueue();
    if (!queue.length) {
      uiState.currentCardId = null;
      uiState.isFlipped = false;
      return null;
    }
    const existing = queue.find(c => c.id === uiState.currentCardId);
    if (existing) return existing;
    uiState.currentCardId = queue[0].id;
    uiState.isFlipped = false;
    return queue[0];
  }

  function selectAnkiDeck(deckId) {
    uiState.activeDeckId = deckId || 'all';
    uiState.studyMode = 'due';
    uiState.currentCardId = null;
    uiState.isFlipped = false;
    renderAnkiWorkspace();
  }

  function enablePracticeMode() {
    uiState.studyMode = 'cram';
    uiState.currentCardId = null;
    uiState.isFlipped = false;
    renderAnkiWorkspace();
  }

  function flipAnkiCard() {
    const card = ensureCurrentCard();
    if (!card) return;
    uiState.isFlipped = !uiState.isFlipped;
    renderStudyCard();
  }

  function rateAnkiCard(rating) {
    const card = ensureCurrentCard();
    if (!card) return;
    if (!uiState.isFlipped) {
      uiState.isFlipped = true;
      renderStudyCard();
      return;
    }

    const now = Date.now();
    const prevRank = getRankInfo(ankiStore.profile.xp).current.hex;
    const prevHealth = computeKnowledgeHealth().score;

    // 1. Update card SM-2 scheduling
    const next = computeSm2Next(card, rating, now);
    card.ease = next.ease;
    card.interval = next.interval;
    card.reps = next.reps;
    card.lapses = next.lapses;
    card.state = next.state;
    card.dueAt = next.dueAt;
    card.lastReviewedAt = now;
    card.totalReviews = (card.totalReviews || 0) + 1;
    if (rating >= 2) card.correctReviews = (card.correctReviews || 0) + 1;

    // 2. TryHackMe-style Points, Combo & Streak
    const p = ankiStore.profile;
    const today = getTodayKey();
    if (!p.dailyHistory[today]) {
      p.dailyHistory[today] = { reviews: 0, xp: 0, correct: 0, goalBonusAwarded: false };
    }

    // Update streak
    if (p.lastStudyDate !== today) {
      const gap = p.lastStudyDate ? daysBetweenDateKeys(p.lastStudyDate, today) : 999;
      p.streak = gap === 1 ? (p.streak || 0) + 1 : 1;
      p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
      p.lastStudyDate = today;
    }

    // Combo + Base XP + Health Delta
    const baseXpTable = { 1: 5, 2: 15, 3: 25, 4: 35 };
    const healthDeltaTable = { 1: -5, 2: 0.5, 3: 2.5, 4: 4 };

    let earnedXp = baseXpTable[rating] || 15;
    if (rating === 1) {
      p.combo = 0;
    } else if (rating >= 3) {
      p.combo = (p.combo || 0) + 1;
      p.bestCombo = Math.max(p.bestCombo || 0, p.combo);
      earnedXp = Math.round(earnedXp * getComboMultiplier(p.combo));
    } else {
      // Hard preserves combo without incrementing
      earnedXp = Math.round(earnedXp * getComboMultiplier(p.combo));
    }

    p.xp = (p.xp || 0) + earnedXp;
    p.totalReviews = (p.totalReviews || 0) + 1;
    if (rating >= 2) p.totalCorrect = (p.totalCorrect || 0) + 1;

    // Trim any invisible overcap before applying damage so 'Again' always feels responsive even at 100% HP
    const currentDelta = Number(p.healthDelta) || 0;
    const nextDelta = currentDelta + (healthDeltaTable[rating] || 0);
    p.healthDelta = Math.max(-25, Math.min(12, nextDelta));

    // Daily stats + Daily Goal Bonus (+100 XP)
    const dHist = p.dailyHistory[today];
    dHist.reviews += 1;
    dHist.xp += earnedXp;
    if (rating >= 2) dHist.correct += 1;

    let dailyBonusXp = 0;
    if (!dHist.goalBonusAwarded && dHist.reviews >= (p.dailyGoal || 10)) {
      dHist.goalBonusAwarded = true;
      dailyBonusXp = 100;
      p.xp += dailyBonusXp;
      dHist.xp += dailyBonusXp;
      notify(`Daily Cyber Mission Complete! +100 Bonus XP & Daily Knowledge Shield Activated.`);
    }

    // Session metrics
    uiState.sessionReviewed += 1;
    if (rating >= 2) uiState.sessionCorrect += 1;
    uiState.sessionXp += earnedXp + dailyBonusXp;

    const newHealth = computeKnowledgeHealth().score;
    const hpDiff = newHealth - prevHealth;
    const newRank = getRankInfo(p.xp).current;

    uiState.lastFeedback = {
      rating,
      xp: earnedXp + dailyBonusXp,
      hpDiff,
      combo: p.combo,
      at: now
    };

    if (newRank.hex !== prevRank) {
      notify(`RANK UP! Promoted to [${newRank.hex}] ${newRank.title} (${p.xp.toLocaleString()} XP)`);
    }

    evaluateBadges(newHealth);
    saveStore();

    // Advance to next card
    const queue = getActiveStudyQueue().filter(c => c.id !== card.id);
    if (queue.length) {
      uiState.currentCardId = queue[0].id;
    } else {
      const refreshed = getActiveStudyQueue();
      uiState.currentCardId = refreshed.length ? refreshed[0].id : null;
    }
    uiState.isFlipped = false;

    renderAnkiWorkspace();
    flashFeedbackAnimation(rating, earnedXp + dailyBonusXp, hpDiff);
  }

  function flashFeedbackAnimation(rating, xp, hpDiff) {
    const badge = document.getElementById('anki-live-feedback');
    if (!badge) return;
    const hpText = hpDiff > 0 ? `+${hpDiff}% HP` : hpDiff < 0 ? `${hpDiff}% HP` : 'HP Stable';
    const toneClass = rating === 1
      ? 'bg-crimsonAlert/20 text-crimsonAlert border-crimsonAlert/50'
      : rating === 2
        ? 'bg-amberAlert/20 text-amberAlert border-amberAlert/50'
        : 'bg-emeraldPulse/20 text-emeraldPulse border-emeraldPulse/50';
    badge.className = `inline-flex items-center gap-2 px-2.5 py-1 rounded text-[11px] font-mono font-bold border transition-all ${toneClass}`;
    badge.textContent = `+${xp} XP · ${hpText}`;
    badge.classList.remove('opacity-0');

    // Brief health bar flash on damage/heal
    const barWrap = document.getElementById('anki-health-bar-wrap');
    if (barWrap) {
      barWrap.classList.remove('ring-2', 'ring-crimsonAlert', 'ring-emeraldPulse');
      if (rating === 1) {
        barWrap.classList.add('ring-2', 'ring-crimsonAlert');
      } else if (rating >= 3) {
        barWrap.classList.add('ring-2', 'ring-emeraldPulse');
      }
      setTimeout(() => barWrap.classList.remove('ring-2', 'ring-crimsonAlert', 'ring-emeraldPulse'), 550);
    }
  }

  // Optional small Recon XP when inspecting Threat-Feed items (capped per unique item/day)
  function awardThreatReconXp(itemId, label) {
    if (!ankiStore || !itemId) return;
    const today = getTodayKey();
    const p = ankiStore.profile;
    if (!p.reconClaimed[today]) p.reconClaimed[today] = [];
    if (p.reconClaimed[today].includes(itemId) || p.reconClaimed[today].length >= 15) return;

    p.reconClaimed[today].push(itemId);
    p.xp = (p.xp || 0) + 5;
    if (!p.dailyHistory[today]) {
      p.dailyHistory[today] = { reviews: 0, xp: 0, correct: 0, goalBonusAwarded: false };
    }
    p.dailyHistory[today].xp += 5;
    evaluateBadges(computeKnowledgeHealth().score);
    saveStore();
    renderGlobalHud();
    renderProfileAndHealth();
  }

  // ===========================================================================
  // ANKI DECK IMPORT (.APKG, .TXT/.TSV/.CSV, .JSON) & EXPORT
  // ===========================================================================
  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureApkgLibraries() {
    if (window.JSZip && window.initSqlJs) return;
    if (!externalLibsPromise) {
      externalLibsPromise = Promise.all([
        loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'),
        loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js')
      ]).catch(err => {
        externalLibsPromise = null;
        throw err;
      });
    }
    await externalLibsPromise;
  }

  // RFC-4180 compliant delimited text parser (handles quotes, escaped quotes, multiline)
  function parseDelimitedRows(text, delimiter) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function parseAnkiTextDeck(text, fallbackDeckName) {
    const rawLines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    let delimiter = null;
    let deckName = fallbackDeckName;
    let tagsColIndex = -1;
    let deckColIndex = -1;
    const bodyLines = [];

    for (const line of rawLines) {
      if (line.startsWith('#')) {
        const lower = line.toLowerCase();
        if (lower.startsWith('#separator:')) {
          const val = lower.slice('#separator:'.length).trim();
          if (val === 'tab' || val === '\\t') delimiter = '\t';
          else if (val === 'comma' || val === ',') delimiter = ',';
          else if (val === 'semicolon' || val === ';') delimiter = ';';
          else if (val === 'pipe' || val === '|') delimiter = '|';
          else if (val === 'space') delimiter = ' ';
        } else if (lower.startsWith('#deck:')) {
          const d = line.slice('#deck:'.length).trim();
          if (d) deckName = d;
        } else if (lower.startsWith('#tags column:')) {
          const n = parseInt(line.slice('#tags column:'.length).trim(), 10);
          if (!Number.isNaN(n) && n > 0) tagsColIndex = n - 1;
        } else if (lower.startsWith('#deck column:')) {
          const n = parseInt(line.slice('#deck column:'.length).trim(), 10);
          if (!Number.isNaN(n) && n > 0) deckColIndex = n - 1;
        }
        continue;
      }
      bodyLines.push(line);
    }

    const bodyText = bodyLines.join('\n').trim();
    if (!bodyText) throw new Error('The file contains no flashcard rows.');

    if (!delimiter) {
      const sample = bodyLines.find(l => l.trim().length > 0) || '';
      if (sample.includes('\t')) delimiter = '\t';
      else if (sample.includes(';')) delimiter = ';';
      else delimiter = ',';
    }

    const rows = parseDelimitedRows(bodyText, delimiter).filter(r => r.some(cell => cell.trim() !== ''));
    if (!rows.length) throw new Error('No cards could be parsed from the file.');

    // Skip standard CSV header row if first row is literally "front,back"
    let startIdx = 0;
    if (rows[0].length >= 2 && /^(front|question|term)$/i.test(rows[0][0].trim()) && /^(back|answer|definition)$/i.test(rows[0][1].trim())) {
      startIdx = 1;
    }

    const grouped = new Map();
    for (let i = startIdx; i < rows.length; i++) {
      const cols = rows[i];
      if (!cols.length) continue;

      let rowDeck = deckName;
      if (deckColIndex >= 0 && cols[deckColIndex]) {
        rowDeck = cols[deckColIndex].trim() || deckName;
      }

      const frontRaw = (cols[0] || '').trim();
      if (!frontRaw) continue;

      let backRaw = (cols[1] || '').trim();
      if (!backRaw && hasClozeSyntax(frontRaw)) {
        backRaw = frontRaw;
      }
      if (!backRaw) continue;

      let tags = [];
      if (tagsColIndex >= 0 && cols[tagsColIndex]) {
        tags = cols[tagsColIndex].trim().split(/\s+/).filter(Boolean);
      } else if (cols.length >= 3 && deckColIndex !== 2) {
        tags = cols[2].trim().split(/[,\s]+/).filter(Boolean);
      }

      if (!grouped.has(rowDeck)) grouped.set(rowDeck, []);
      grouped.get(rowDeck).push({ front: frontRaw, back: backRaw, tags });
    }

    if (grouped.size === 0) {
      throw new Error('Could not find valid Front/Back or Cloze card pairs in this file.');
    }
    return grouped;
  }

  async function parseApkgFile(arrayBuffer, fallbackDeckName) {
    await ensureApkgLibraries();
    const zip = await window.JSZip.loadAsync(arrayBuffer);

    const anki21Entry = zip.file('collection.anki21');
    const anki2Entry = zip.file('collection.anki2');
    const anki21bEntry = zip.file('collection.anki21b');

    const dbEntry = anki21Entry || anki2Entry;
    if (!dbEntry) {
      if (anki21bEntry) {
        throw new Error('This .apkg uses Anki 23+ Zstd (.anki21b) compression. In Anki Desktop, re-export with "Support older Anki versions" enabled, or export as "Notes in Plain Text (.txt)".');
      }
      throw new Error('Invalid .apkg package: missing collection.anki21 / collection.anki2 SQLite database.');
    }

    const dbBytes = new Uint8Array(await dbEntry.async('arraybuffer'));
    const SQL = await window.initSqlJs({
      locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
    });
    const db = new SQL.Database(dbBytes);

    try {
      // Read deck names from `col.decks` JSON
      const deckNames = new Map();
      try {
        const colRes = db.exec('SELECT decks FROM col LIMIT 1');
        if (colRes.length && colRes[0].values.length) {
          const decksJson = JSON.parse(colRes[0].values[0][0] || '{}');
          Object.values(decksJson).forEach(d => {
            if (d && d.id != null && d.name) deckNames.set(String(d.id), d.name);
          });
        }
      } catch {
        // Fallback to filename if col.decks is unavailable
      }

      // Map note id -> deck id via cards table
      const noteDeckMap = new Map();
      try {
        const cardsRes = db.exec('SELECT nid, did FROM cards');
        if (cardsRes.length) {
          cardsRes[0].values.forEach(([nid, did]) => {
            if (!noteDeckMap.has(String(nid))) noteDeckMap.set(String(nid), String(did));
          });
        }
      } catch {
        // Ignore if cards table missing
      }

      const notesRes = db.exec('SELECT id, flds, tags FROM notes');
      if (!notesRes.length || !notesRes[0].values.length) {
        throw new Error('No notes found inside this .apkg deck.');
      }

      const grouped = new Map();
      notesRes[0].values.forEach(([nid, flds, tagsStr]) => {
        const parts = String(flds || '').split('\x1f');
        const front = (parts[0] || '').trim();
        let back = (parts[1] || '').trim();
        if (!front) return;

        // Detect Anki 23+ legacy stub note when only .anki21b holds the real notes
        if (front.includes('Please update to the latest Anki version') && anki21bEntry) {
          return;
        }
        if (!back && hasClozeSyntax(front)) {
          back = front;
        }
        if (!back && parts.length > 2) {
          back = parts.slice(1).filter(Boolean).join('<br>');
        }
        if (!back) return;

        const did = noteDeckMap.get(String(nid));
        let dName = (did && deckNames.get(did)) || fallbackDeckName;
        if (dName === 'Default') dName = fallbackDeckName;

        const tags = String(tagsStr || '').trim().split(/\s+/).filter(Boolean);
        if (!grouped.has(dName)) grouped.set(dName, []);
        grouped.get(dName).push({ front, back, tags });
      });

      if (grouped.size === 0) {
        if (anki21bEntry) {
          throw new Error('This .apkg uses Anki 23+ Zstd (.anki21b) format. Re-export from Anki with "Support older Anki versions" checked, or export as "Notes in Plain Text (.txt)".');
        }
        throw new Error('No importable cards were found in this .apkg archive.');
      }

      return grouped;
    } finally {
      db.close();
    }
  }

  function parseJsonDeck(text, fallbackDeckName) {
    const data = JSON.parse(text);
    const grouped = new Map();

    // Format A: Threat-Feed Anki JSON export { decks, cards }
    if (data && Array.isArray(data.decks) && Array.isArray(data.cards)) {
      const dMap = new Map(data.decks.map(d => [d.id, d.name || fallbackDeckName]));
      data.cards.forEach(c => {
        if (!c.front || !c.back) return;
        const dName = dMap.get(c.deckId) || fallbackDeckName;
        if (!grouped.has(dName)) grouped.set(dName, []);
        grouped.get(dName).push({ front: c.front, back: c.back, tags: c.tags || [] });
      });
      return grouped;
    }

    // Format B: Simple array of { front, back, tags?, deck? }
    const arr = Array.isArray(data) ? data : (Array.isArray(data.cards) ? data.cards : null);
    if (!arr) throw new Error('JSON must be an array of { front, back } cards or a Threat-Feed Anki backup.');

    arr.forEach(item => {
      const front = item.front || item.question || item.term;
      const back = item.back || item.answer || item.definition;
      if (!front || !back) return;
      const dName = item.deck || fallbackDeckName;
      if (!grouped.has(dName)) grouped.set(dName, []);
      grouped.get(dName).push({ front, back, tags: item.tags || [] });
    });

    if (grouped.size === 0) throw new Error('No valid { front, back } cards found in JSON.');
    return grouped;
  }

  async function importAnkiFile(file) {
    if (!file) return;
    const statusEl = document.getElementById('anki-import-status');
    const cleanName = file.name.replace(/\.(apkg|txt|tsv|csv|json)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Imported Anki Deck';
    const ext = (file.name.split('.').pop() || '').toLowerCase();

    if (statusEl) {
      statusEl.className = 'text-[11px] font-mono text-cyanAlert';
      statusEl.textContent = `Parsing ${file.name}...`;
    }

    try {
      let grouped = null;
      if (ext === 'apkg') {
        const buf = await file.arrayBuffer();
        grouped = await parseApkgFile(buf, cleanName);
      } else if (ext === 'json') {
        const text = await file.text();
        grouped = parseJsonDeck(text, cleanName);
      } else if (ext === 'txt' || ext === 'tsv' || ext === 'csv') {
        const text = await file.text();
        grouped = parseAnkiTextDeck(text, cleanName);
      } else {
        throw new Error(`Unsupported file type ".${ext}". Use .apkg, .txt, .tsv, .csv, or .json.`);
      }

      let totalImported = 0;
      let firstDeckId = null;

      grouped.forEach((items, deckName) => {
        let deck = ankiStore.decks.find(d => d.name.toLowerCase() === deckName.toLowerCase());
        if (!deck) {
          deck = {
            id: uid('deck'),
            name: deckName,
            description: `Imported from ${file.name} (${items.length} cards).`,
            source: 'imported',
            createdAt: Date.now(),
            tag: ext.toUpperCase()
          };
          ankiStore.decks.push(deck);
        }
        if (!firstDeckId) firstDeckId = deck.id;

        items.forEach(item => {
          ankiStore.cards.push(createCardObject({
            deckId: deck.id,
            front: item.front,
            back: item.back,
            tags: item.tags || []
          }));
          totalImported += 1;
        });
      });

      // Reward TryHackMe-style XP for importing a deck
      ankiStore.profile.importedDecksCount = (ankiStore.profile.importedDecksCount || 0) + 1;
      ankiStore.profile.xp = (ankiStore.profile.xp || 0) + 25;
      evaluateBadges(computeKnowledgeHealth().score);
      saveStore();

      if (firstDeckId) {
        uiState.activeDeckId = firstDeckId;
        uiState.currentCardId = null;
        uiState.isFlipped = false;
      }

      if (statusEl) {
        statusEl.className = 'text-[11px] font-mono text-emeraldPulse';
        statusEl.textContent = `Imported ${totalImported} card${totalImported === 1 ? '' : 's'} across ${grouped.size} deck${grouped.size === 1 ? '' : 's'} (+25 XP).`;
      }
      notify(`Imported ${totalImported} Anki cards from ${file.name} (+25 XP)!`);
      renderAnkiWorkspace();
    } catch (err) {
      console.error('Anki import error:', err);
      if (statusEl) {
        statusEl.className = 'text-[11px] font-mono text-crimsonAlert';
        statusEl.textContent = err.message || 'Failed to import Anki deck.';
      }
      notify(err.message || 'Anki deck import failed.');
    }
  }

  function exportActiveDeckToAnkiTxt() {
    const cards = getDeckCards(uiState.activeDeckId);
    if (!cards.length) {
      notify('No cards in the selected deck to export.');
      return;
    }
    const deckObj = ankiStore.decks.find(d => d.id === uiState.activeDeckId);
    const deckTitle = deckObj ? deckObj.name : 'Threat-Feed All Cyber Decks';

    const sanitizeField = s => String(s || '').replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
    const lines = [
      '#separator:tab',
      '#html:true',
      `#deck:${deckTitle}`,
      '#tags column:3'
    ];
    cards.forEach(c => {
      lines.push(`${sanitizeField(c.front)}\t${sanitizeField(c.back)}\t${(c.tags || []).join(' ')}`);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deckTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-anki.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    notify(`Exported ${cards.length} cards to Anki-compatible .txt file.`);
  }

  function exportFullBackupJson() {
    const blob = new Blob([JSON.stringify(ankiStore, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `threatfeed-anki-backup-${getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    notify('Exported full Anki decks & XP progress backup (.json).');
  }

  // ===========================================================================
  // CREATE CUSTOM DECK / CARD & THREAT-FEED ONE-CLICK INTEL -> ANKI BRIDGE
  // ===========================================================================
  function ensureIntelDeck() {
    let deck = ankiStore.decks.find(d => d.id === 'deck-live-intel');
    if (!deck) {
      deck = {
        id: 'deck-live-intel',
        name: 'Saved Threat Intel Cards',
        description: 'Flashcards captured directly from live Threat-Feed news, CVEs, TTPs & podcasts.',
        source: 'custom',
        createdAt: Date.now(),
        tag: 'LIVE CTI'
      };
      ankiStore.decks.unshift(deck);
    }
    return deck;
  }

  function createCardFromThreatIntel({ front, back, tags = [], label = 'Threat Intel' }) {
    if (!ankiStore) ankiStore = loadStore();
    const deck = ensureIntelDeck();
    const duplicate = ankiStore.cards.find(c => c.deckId === deck.id && c.front === front);
    if (duplicate) {
      notify(`Already in "${deck.name}" Anki deck.`);
      return;
    }

    ankiStore.cards.unshift(createCardObject({
      deckId: deck.id,
      front,
      back,
      tags
    }));
    ankiStore.profile.intelCardsCreated = (ankiStore.profile.intelCardsCreated || 0) + 1;
    ankiStore.profile.xp = (ankiStore.profile.xp || 0) + 10;
    evaluateBadges(computeKnowledgeHealth().score);
    saveStore();
    renderAnkiWorkspace();
    notify(`Added "${label}" to Anki deck "${deck.name}" (+10 XP)!`);
  }

  function addCustomAnkiCard(event) {
    event.preventDefault();
    const deckSelect = document.getElementById('anki-new-card-deck');
    const newDeckInput = document.getElementById('anki-new-deck-name');
    const frontEl = document.getElementById('anki-new-card-front');
    const backEl = document.getElementById('anki-new-card-back');
    const tagsEl = document.getElementById('anki-new-card-tags');

    const front = (frontEl?.value || '').trim();
    const back = (backEl?.value || '').trim();
    if (!front || (!back && !hasClozeSyntax(front))) {
      notify('Enter both a Front and Back (or use {{c1::cloze}} syntax on the Front).');
      return;
    }

    let deckId = deckSelect?.value || 'deck-uk-cyber-soc';
    const customDeckName = (newDeckInput?.value || '').trim();
    if (deckId === '__new__') {
      if (!customDeckName) {
        notify('Enter a name for the new Anki deck.');
        return;
      }
      const newDeck = {
        id: uid('deck'),
        name: customDeckName,
        description: 'Custom cybersecurity study deck.',
        source: 'custom',
        createdAt: Date.now(),
        tag: 'CUSTOM'
      };
      ankiStore.decks.push(newDeck);
      deckId = newDeck.id;
    }

    const tags = (tagsEl?.value || '').split(/[,\s]+/).map(t => t.trim()).filter(Boolean);
    ankiStore.cards.unshift(createCardObject({
      deckId,
      front,
      back: back || front,
      tags
    }));
    ankiStore.profile.xp = (ankiStore.profile.xp || 0) + 10;
    evaluateBadges(computeKnowledgeHealth().score);
    saveStore();

    if (frontEl) frontEl.value = '';
    if (backEl) backEl.value = '';
    if (tagsEl) tagsEl.value = '';
    if (newDeckInput) newDeckInput.value = '';

    closeAnkiModal();
    selectAnkiDeck(deckId);
    notify('Flashcard added to Anki deck (+10 XP).');
  }

  function deleteAnkiDeck(deckId) {
    const deck = ankiStore.decks.find(d => d.id === deckId);
    if (!deck) return;
    if (deck.source === 'builtin') {
      notify('Built-in Threat-Feed decks cannot be deleted (you can reset their review progress instead).');
      return;
    }
    ankiStore.decks = ankiStore.decks.filter(d => d.id !== deckId);
    ankiStore.cards = ankiStore.cards.filter(c => c.deckId !== deckId);
    if (uiState.activeDeckId === deckId) uiState.activeDeckId = 'all';
    saveStore();
    renderAnkiWorkspace();
    notify(`Deleted deck "${deck.name}".`);
  }

  function deleteAnkiCard(cardId) {
    ankiStore.cards = ankiStore.cards.filter(c => c.id !== cardId);
    if (uiState.currentCardId === cardId) {
      uiState.currentCardId = null;
      uiState.isFlipped = false;
    }
    saveStore();
    renderAnkiWorkspace();
    notify('Card removed from deck.');
  }

  function resetAnkiProgress() {
    if (!confirm('Reset all card schedules, Cyber Knowledge Health, XP points, and streaks? Custom/imported decks will be kept with fresh schedules.')) {
      return;
    }
    const now = Date.now();
    ankiStore.cards.forEach(c => {
      c.ease = 2.5;
      c.interval = 0;
      c.reps = 0;
      c.lapses = 0;
      c.state = 'new';
      c.dueAt = now;
      c.lastReviewedAt = null;
      c.totalReviews = 0;
      c.correctReviews = 0;
    });
    const freshProfile = createDefaultStore().profile;
    ankiStore.profile = freshProfile;
    uiState.sessionReviewed = 0;
    uiState.sessionCorrect = 0;
    uiState.sessionXp = 0;
    uiState.currentCardId = null;
    uiState.isFlipped = false;
    saveStore();
    renderAnkiWorkspace();
    notify('Anki study schedules, Knowledge Health, and TryHackMe XP reset.');
  }

  // ===========================================================================
  // MODAL CONTROLS (ADD CARD / CREATE DECK)
  // ===========================================================================
  function openAnkiModal() {
    const dialog = document.getElementById('anki-card-modal');
    if (!dialog) return;
    populateDeckSelect();
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', 'open');
    }
  }

  function closeAnkiModal() {
    const dialog = document.getElementById('anki-card-modal');
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  function populateDeckSelect() {
    const select = document.getElementById('anki-new-card-deck');
    const newWrap = document.getElementById('anki-new-deck-wrap');
    if (!select) return;
    select.innerHTML = ankiStore.decks.map(d =>
      `<option value="${escapeText(d.id)}" ${d.id === uiState.activeDeckId ? 'selected' : ''}>${escapeText(d.name)}</option>`
    ).join('') + `<option value="__new__">+ Create New Deck...</option>`;
    if (newWrap) newWrap.classList.toggle('hidden', select.value !== '__new__');
  }

  // ===========================================================================
  // RENDERING: GLOBAL TOP HUD, HEALTH BAR, TRYHACKME PROFILE, DECKS & CARD STAGE
  // ===========================================================================
  function getToneClasses(tone) {
    if (tone === 'crimson') {
      return {
        text: 'text-crimsonAlert',
        bg: 'bg-crimsonAlert',
        badge: 'bg-crimsonAlert/15 text-crimsonAlert border-crimsonAlert/40',
        gradient: 'from-crimsonAlert to-rose-400'
      };
    }
    if (tone === 'amber') {
      return {
        text: 'text-amberAlert',
        bg: 'bg-amberAlert',
        badge: 'bg-amberAlert/15 text-amberAlert border-amberAlert/40',
        gradient: 'from-amberAlert to-yellow-300'
      };
    }
    if (tone === 'cyan') {
      return {
        text: 'text-cyanAlert',
        bg: 'bg-cyanAlert',
        badge: 'bg-cyanAlert/15 text-cyanAlert border-cyanAlert/40',
        gradient: 'from-emeraldMuted to-cyanAlert'
      };
    }
    return {
      text: 'text-emeraldPulse',
      bg: 'bg-emeraldPulse',
      badge: 'bg-emeraldPulse/15 text-emeraldPulse border-emeraldPulse/40',
      gradient: 'from-emeraldMuted via-emeraldPulse to-cyanAlert'
    };
  }

  function renderGlobalHud() {
    const health = computeKnowledgeHealth();
    const rank = getRankInfo(ankiStore.profile.xp);
    const streak = getEffectiveStreak();
    const tone = getToneClasses(health.statusTone);

    const hudHpFill = document.getElementById('hud-hp-fill');
    const hudHpVal = document.getElementById('hud-hp-val');
    const hudRankBadge = document.getElementById('hud-rank-badge');
    const hudXpVal = document.getElementById('hud-xp-val');
    const hudStreakVal = document.getElementById('hud-streak-val');
    const hudHpBar = document.getElementById('hud-hp-progressbar');

    if (hudHpFill) {
      hudHpFill.style.width = `${health.score}%`;
      hudHpFill.className = `h-full rounded-full bg-gradient-to-r ${tone.gradient} transition-all duration-500`;
    }
    if (hudHpBar) hudHpBar.setAttribute('aria-valuenow', String(health.score));
    if (hudHpVal) {
      hudHpVal.textContent = `${health.score}%`;
      hudHpVal.className = `font-mono text-[11px] font-bold tabular-nums ${tone.text}`;
    }
    if (hudRankBadge) {
      hudRankBadge.textContent = `[${rank.current.hex}] ${rank.current.title.toUpperCase()}`;
    }
    if (hudXpVal) {
      hudXpVal.textContent = `${ankiStore.profile.xp.toLocaleString()} PTS`;
    }
    if (hudStreakVal) {
      hudStreakVal.textContent = `${streak}d`;
    }

    // Sidebar mini due count
    const sideDue = document.getElementById('sidebar-anki-due-badge');
    if (sideDue) {
      const dueCount = getDueQueue('all').length;
      sideDue.textContent = dueCount > 99 ? '99+' : String(dueCount);
    }
  }

  function renderProfileAndHealth() {
    const p = ankiStore.profile;
    const health = computeKnowledgeHealth();
    const rank = getRankInfo(p.xp);
    const streak = getEffectiveStreak();
    const tone = getToneClasses(health.statusTone);
    const mult = getComboMultiplier(p.combo);

    // 1. Cyber Knowledge Health Bar
    const hpScoreEl = document.getElementById('anki-health-score');
    const hpStatusEl = document.getElementById('anki-health-status');
    const hpFillEl = document.getElementById('anki-health-fill');
    const hpProgEl = document.getElementById('anki-health-progressbar');
    const hpRetEl = document.getElementById('anki-health-retention');
    const hpDecayEl = document.getElementById('anki-health-decay');
    const hpMasterEl = document.getElementById('anki-health-mastered');
    const hpShieldEl = document.getElementById('anki-health-shield');

    if (hpScoreEl) {
      hpScoreEl.textContent = `${health.score}%`;
      hpScoreEl.className = `text-2xl sm:text-3xl font-display font-extrabold tabular-nums ${tone.text}`;
    }
    if (hpStatusEl) {
      hpStatusEl.textContent = health.statusLabel;
      hpStatusEl.className = `px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${tone.badge}`;
    }
    if (hpFillEl) {
      hpFillEl.style.width = `${health.score}%`;
      hpFillEl.className = `h-full rounded bg-gradient-to-r ${tone.gradient} transition-all duration-500 relative`;
    }
    if (hpProgEl) hpProgEl.setAttribute('aria-valuenow', String(health.score));
    if (hpRetEl) hpRetEl.textContent = p.totalReviews > 0 ? `${health.rawAccuracyPct}%` : 'Calibrating';
    if (hpDecayEl) {
      hpDecayEl.textContent = health.overdueCount > 0 ? `${health.overdueCount} overdue (-${health.totalDecay} HP)` : '0 overdue';
      hpDecayEl.className = health.overdueCount > 0 ? 'font-mono font-bold text-amberAlert' : 'font-mono font-bold text-emeraldPulse';
    }
    if (hpMasterEl) hpMasterEl.textContent = `${health.masteredCount} / ${health.totalCards}`;
    if (hpShieldEl) {
      hpShieldEl.textContent = health.dailyShield ? 'ACTIVE (+6 HP)' : `${health.todayReviews}/${health.dailyGoal} cards`;
      hpShieldEl.className = health.dailyShield ? 'font-mono font-bold text-emeraldPulse' : 'font-mono font-semibold text-gray-300';
    }

    // 2. TryHackMe-Style Points, Rank & Streak Card
    const rankHexEl = document.getElementById('anki-rank-hex');
    const rankTitleEl = document.getElementById('anki-rank-title');
    const rankTopEl = document.getElementById('anki-rank-top');
    const xpTotalEl = document.getElementById('anki-xp-total');
    const xpNextEl = document.getElementById('anki-xp-next');
    const xpFillEl = document.getElementById('anki-xp-fill');
    const xpProgEl = document.getElementById('anki-xp-progressbar');
    const streakEl = document.getElementById('anki-streak-count');
    const comboEl = document.getElementById('anki-combo-badge');

    if (rankHexEl) rankHexEl.textContent = `[${rank.current.hex}]`;
    if (rankTitleEl) rankTitleEl.textContent = rank.current.title;
    if (rankTopEl) rankTopEl.textContent = rank.current.topPct;
    if (xpTotalEl) xpTotalEl.textContent = `${p.xp.toLocaleString()} PTS`;
    if (xpNextEl) {
      xpNextEl.textContent = rank.next
        ? `${rank.xpToNext.toLocaleString()} pts to [${rank.next.hex}] ${rank.next.title}`
        : 'MAX RANK ACHIEVED';
    }
    if (xpFillEl) xpFillEl.style.width = `${rank.progressPct}%`;
    if (xpProgEl) xpProgEl.setAttribute('aria-valuenow', String(rank.progressPct));
    if (streakEl) streakEl.textContent = `${streak} Day${streak === 1 ? '' : 's'}`;
    if (comboEl) {
      comboEl.textContent = p.combo > 0 ? `COMBO ${p.combo} (${mult}x XP)` : '1.0x XP';
      comboEl.className = p.combo >= 5
        ? 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amberAlert/20 text-amberAlert border border-amberAlert/40'
        : p.combo >= 3
          ? 'px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emeraldPulse/15 text-emeraldPulse border border-emeraldPulse/40'
          : 'px-2 py-0.5 rounded text-[10px] font-mono bg-slateSurface text-gray-300 border border-borderDark';
    }

    // 3. 7-Day Activity Strip
    const heatStrip = document.getElementById('anki-7day-strip');
    if (heatStrip) {
      const cells = [];
      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(Date.now() - offset * DAY_MS);
        const key = getTodayKey(d);
        const dayShort = d.toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2);
        const rev = p.dailyHistory[key]?.reviews || 0;
        let bg = 'bg-slateSurface border-borderDark text-gray-500';
        if (rev >= (p.dailyGoal || 10)) bg = 'bg-emeraldPulse/30 border-emeraldPulse text-emeraldPulse';
        else if (rev >= 4) bg = 'bg-emeraldPulse/15 border-emeraldPulse/50 text-emeraldPulse';
        else if (rev >= 1) bg = 'bg-cyanAlert/15 border-cyanAlert/40 text-cyanAlert';
        cells.push(`
          <div title="${key}: ${rev} review${rev === 1 ? '' : 's'}" class="flex flex-col items-center justify-center rounded border px-1.5 py-1 ${bg}">
            <span class="text-[9px] font-mono uppercase">${dayShort}</span>
            <span class="text-[10px] font-mono font-bold tabular-nums">${rev}</span>
          </div>
        `);
      }
      heatStrip.innerHTML = cells.join('');
    }

    // 4. Badges Strip
    const badgeWrap = document.getElementById('anki-badges-grid');
    if (badgeWrap) {
      const unlocked = new Set(p.badges || []);
      badgeWrap.innerHTML = BADGE_CATALOG.map(b => {
        const isUnlocked = unlocked.has(b.id);
        return `
          <div title="${escapeText(b.desc)}" class="flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono transition ${isUnlocked
            ? 'bg-emeraldPulse/10 border-emeraldPulse/40 text-white'
            : 'bg-obsidian border-borderDark text-gray-600 opacity-60 grayscale'}">
            <span>${b.icon}</span>
            <span class="truncate">${escapeText(b.name)}</span>
          </div>
        `;
      }).join('');
    }
  }

  function renderDeckList() {
    const listEl = document.getElementById('anki-deck-list');
    if (!listEl) return;

    const totalCards = ankiStore.cards.length;
    const totalDue = getDueQueue('all').length;

    const allActive = uiState.activeDeckId === 'all';
    let html = `
      <button type="button" onclick="AnkiDojo.selectDeck('all')" class="w-full text-left p-3 rounded-lg border transition cursor-pointer ${allActive
        ? 'bg-emeraldPulse/10 border-emeraldPulse text-white'
        : 'bg-obsidian border-borderDark hover:border-gray-500 text-gray-300'}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-bold truncate">All Cyber Decks</span>
          <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-emeraldPulse/15 text-emeraldPulse border border-emeraldPulse/30 tabular-nums">${totalDue} due</span>
        </div>
        <div class="flex items-center justify-between mt-1 text-[10px] font-mono text-gray-400">
          <span>Combined Study Queue</span>
          <span class="tabular-nums">${totalCards} cards</span>
        </div>
      </button>
    `;

    ankiStore.decks.forEach(deck => {
      const deckCards = ankiStore.cards.filter(c => c.deckId === deck.id);
      const dueCount = getDueQueue(deck.id).length;
      const mastered = deckCards.filter(c => c.state === 'review' && c.interval >= 1).length;
      const pct = deckCards.length ? Math.round((mastered / deckCards.length) * 100) : 0;
      const isSelected = uiState.activeDeckId === deck.id;

      html += `
        <div onclick="AnkiDojo.selectDeck('${escapeText(deck.id)}')" class="p-3 rounded-lg border transition cursor-pointer group ${isSelected
          ? 'bg-emeraldPulse/10 border-emeraldPulse'
          : 'bg-obsidian border-borderDark hover:border-gray-500'}">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-bold text-white truncate">${escapeText(deck.name)}</span>
                <span class="px-1.5 py-0.2 rounded font-mono text-[9px] bg-slateSurface text-gray-400 border border-borderDark shrink-0">${escapeText(deck.tag || deck.source)}</span>
              </div>
              <p class="text-[10px] text-gray-400 line-clamp-1 mt-0.5">${escapeText(deck.description || '')}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${dueCount > 0 ? 'bg-amberAlert/15 text-amberAlert border-amberAlert/30' : 'bg-emeraldPulse/15 text-emeraldPulse border-emeraldPulse/30'} border tabular-nums">${dueCount} due</span>
              ${deck.source !== 'builtin' ? `<button type="button" onclick="event.stopPropagation(); AnkiDojo.deleteDeck('${escapeText(deck.id)}')" title="Delete deck" aria-label="Delete deck" class="p-1 rounded text-gray-500 hover:text-crimsonAlert hover:bg-crimsonAlert/10 cursor-pointer">&times;</button>` : ''}
            </div>
          </div>
          <div class="mt-2 flex items-center gap-2">
            <div class="flex-1 h-1.5 bg-slateSurface rounded-full overflow-hidden">
              <div class="h-full bg-emeraldPulse rounded-full transition-all duration-300" style="width:${pct}%"></div>
            </div>
            <span class="text-[10px] font-mono text-gray-400 tabular-nums shrink-0">${mastered}/${deckCards.length}</span>
          </div>
        </div>
      `;
    });

    listEl.innerHTML = html;
  }

  function renderBrowseCards() {
    const container = document.getElementById('anki-browse-list');
    if (!container) return;
    const q = (uiState.browseQuery || '').toLowerCase();
    const deckMap = new Map(ankiStore.decks.map(d => [d.id, d.name]));
    const pool = getDeckCards(uiState.activeDeckId).filter(c => {
      if (!q) return true;
      return `${c.front} ${c.back} ${(c.tags || []).join(' ')} ${deckMap.get(c.deckId) || ''}`.toLowerCase().includes(q);
    });

    if (!pool.length) {
      container.innerHTML = `<div class="p-4 text-center text-xs text-gray-500 font-mono">No matching flashcards in this deck.</div>`;
      return;
    }

    container.innerHTML = pool.slice(0, 60).map(c => {
      const plainFront = sanitizeCardHtml(c.front).replace(/<[^>]+>/g, ' ').slice(0, 110);
      const dueStr = c.state === 'new' ? 'NEW' : (c.dueAt <= Date.now() ? 'DUE' : `${c.interval}d`);
      return `
        <div class="p-2.5 rounded bg-obsidian border border-borderDark flex items-start justify-between gap-2 text-xs">
          <div class="min-w-0">
            <div class="text-gray-200 font-medium truncate">${plainFront}</div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-mono text-gray-500">
              <span class="text-emeraldPulse">${escapeText(deckMap.get(c.deckId) || '')}</span>
              <span>·</span>
              <span>${dueStr}</span>
              ${(c.tags || []).slice(0, 3).map(t => `<span class="px-1 rounded bg-slateSurface text-gray-400">#${escapeText(t)}</span>`).join('')}
            </div>
          </div>
          <button type="button" onclick="AnkiDojo.deleteCard('${escapeText(c.id)}')" title="Delete card" class="text-gray-500 hover:text-crimsonAlert px-1.5 py-0.5 rounded hover:bg-crimsonAlert/10 cursor-pointer shrink-0">&times;</button>
        </div>
      `;
    }).join('');
  }

  function renderStudyCard() {
    const stageEl = document.getElementById('anki-study-stage');
    if (!stageEl) return;

    const queue = getActiveStudyQueue();
    const card = ensureCurrentCard();
    const deckObj = ankiStore.decks.find(d => d.id === uiState.activeDeckId);
    const activeDeckName = deckObj ? deckObj.name : 'All Cyber Decks';

    // Update queue counter pill
    const queuePill = document.getElementById('anki-queue-pill');
    if (queuePill) {
      queuePill.textContent = uiState.studyMode === 'cram'
        ? `PRACTICE MODE · ${queue.length} cards`
        : `${queue.length} card${queue.length === 1 ? '' : 's'} due`;
    }

    if (!card) {
      const totalInDeck = getDeckCards(uiState.activeDeckId).length;
      stageEl.innerHTML = `
        <div class="p-8 rounded-xl bg-obsidian border border-emeraldPulse/40 text-center space-y-3">
          <div class="w-12 h-12 mx-auto rounded-full bg-emeraldPulse/15 border border-emeraldPulse/40 flex items-center justify-center text-emeraldPulse text-xl">✓</div>
          <h3 class="text-base font-bold text-white">Deck Cleared: ${escapeText(activeDeckName)}</h3>
          <p class="text-xs text-gray-400 max-w-md mx-auto">
            All scheduled spaced-repetition reviews for this deck are complete. Your Cyber Knowledge Health is fortified!
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-2">
            ${totalInDeck > 0 ? `
              <button type="button" onclick="AnkiDojo.practiceAgain()" class="px-3.5 py-2 rounded text-xs font-semibold bg-emeraldPulse text-obsidian hover:bg-cyanAlert transition cursor-pointer">
                Practice / Cram Deck (${totalInDeck} cards)
              </button>
            ` : ''}
            <button type="button" onclick="AnkiDojo.openAddModal()" class="px-3.5 py-2 rounded text-xs font-semibold bg-slateSurface hover:bg-gray-700 text-gray-200 border border-borderDark transition cursor-pointer">
              + Create Card
            </button>
          </div>
        </div>
      `;
      return;
    }

    const cardDeck = ankiStore.decks.find(d => d.id === card.deckId);
    const safeFront = sanitizeCardHtml(card.front);
    const safeBack = sanitizeCardHtml(card.back);
    const isCloze = card.cardType === 'cloze' || hasClozeSyntax(card.front);

    const renderedFront = isCloze ? renderClozeFront(safeFront) : safeFront;
    const renderedBack = isCloze
      ? `${renderClozeBack(safeFront)}${safeBack && safeBack !== safeFront ? `<div class="mt-3 pt-3 border-t border-borderDark text-xs text-gray-300">${safeBack}</div>` : ''}`
      : safeBack;

    const stateBadgeClass = card.state === 'new'
      ? 'bg-cyanAlert/15 text-cyanAlert border-cyanAlert/40'
      : card.state === 'relearning'
        ? 'bg-crimsonAlert/15 text-crimsonAlert border-crimsonAlert/40'
        : 'bg-emeraldPulse/15 text-emeraldPulse border-emeraldPulse/40';

    const againInt = previewIntervalText(card, 1);
    const hardInt = previewIntervalText(card, 2);
    const goodInt = previewIntervalText(card, 3);
    const easyInt = previewIntervalText(card, 4);

    const mult = getComboMultiplier(ankiStore.profile.combo);
    const goodXp = Math.round(25 * getComboMultiplier(ankiStore.profile.combo + 1));
    const easyXp = Math.round(35 * getComboMultiplier(ankiStore.profile.combo + 1));
    const hardXp = Math.round(15 * mult);

    stageEl.innerHTML = `
      <div class="rounded-xl bg-obsidian border border-borderDark overflow-hidden flex flex-col justify-between min-h-[340px]">
        <!-- Card Meta Strip -->
        <div class="px-4 py-2.5 bg-charcoal/80 border-b border-borderDark flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${stateBadgeClass}">${escapeText(card.state)}</span>
            <span class="text-gray-300 font-semibold">${escapeText(cardDeck ? cardDeck.name : activeDeckName)}</span>
            ${isCloze ? `<span class="px-1.5 py-0.2 rounded bg-podcastViolet/20 text-purple-300 border border-podcastViolet/40 text-[10px]">CLOZE</span>` : ''}
          </div>
          <div class="flex items-center gap-2 text-[10px] text-gray-400 tabular-nums">
            <span>Ease ${(Number(card.ease) || 2.5).toFixed(2)}</span>
            <span>·</span>
            <span>Reps ${card.reps || 0}</span>
            <span>·</span>
            <span>${queue.length} left</span>
          </div>
        </div>

        <!-- Card Content Body -->
        <div class="p-5 sm:p-6 flex-1 flex flex-col justify-center space-y-4">
          <div>
            <div class="text-[10px] font-mono uppercase tracking-widest text-gray-500 mb-2">
              ${uiState.isFlipped ? 'Prompt' : 'Recall Prompt (Space to Reveal)'}
            </div>
            <div class="text-sm sm:text-base text-white leading-relaxed anki-card-prose">
              ${renderedFront}
            </div>
          </div>

          ${uiState.isFlipped ? `
            <div class="pt-4 border-t border-emeraldPulse/30 animate-fade-in">
              <div class="text-[10px] font-mono uppercase tracking-widest text-emeraldPulse mb-2 flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-emeraldPulse"></span>
                Verified Cyber Intel / Answer
              </div>
              <div class="text-xs sm:text-sm text-gray-200 leading-relaxed bg-charcoal/90 p-4 rounded-lg border border-borderDark anki-card-prose">
                ${renderedBack}
              </div>
            </div>
          ` : ''}

          ${(card.tags && card.tags.length) ? `
            <div class="flex flex-wrap gap-1.5 pt-1">
              ${card.tags.map(t => `<span class="px-2 py-0.5 rounded font-mono text-[10px] bg-slateSurface text-gray-400 border border-borderDark">#${escapeText(t)}</span>`).join('')}
            </div>
          ` : ''}
        </div>

        <!-- Card Action Footer -->
        <div class="p-4 bg-charcoal/70 border-t border-borderDark">
          ${!uiState.isFlipped ? `
            <button type="button" onclick="AnkiDojo.flipCard()" class="w-full py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold bg-emeraldPulse hover:bg-cyanAlert text-obsidian transition cursor-pointer flex items-center justify-center gap-2">
              <span>Show Answer</span>
              <kbd class="px-1.5 py-0.5 rounded bg-obsidian/25 text-[10px] font-mono">Space</kbd>
            </button>
          ` : `
            <div class="space-y-2">
              <div class="text-[10px] font-mono text-gray-400 text-center">
                Rate your recall (Keys <kbd class="px-1 rounded bg-slateSurface text-gray-200">1</kbd>–<kbd class="px-1 rounded bg-slateSurface text-gray-200">4</kbd>) — Updates SM-2 interval, Knowledge Health &amp; Points
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button type="button" onclick="AnkiDojo.rateCard(1)" class="p-2.5 rounded-lg bg-crimsonAlert/15 hover:bg-crimsonAlert hover:text-white text-crimsonAlert border border-crimsonAlert/40 transition cursor-pointer flex flex-col items-center">
                  <span class="text-xs font-bold">1 · Again</span>
                  <span class="text-[10px] font-mono opacity-85">${againInt} · +5 XP · -HP</span>
                </button>
                <button type="button" onclick="AnkiDojo.rateCard(2)" class="p-2.5 rounded-lg bg-amberAlert/15 hover:bg-amberAlert hover:text-obsidian text-amberAlert border border-amberAlert/40 transition cursor-pointer flex flex-col items-center">
                  <span class="text-xs font-bold">2 · Hard</span>
                  <span class="text-[10px] font-mono opacity-85">${hardInt} · +${hardXp} XP</span>
                </button>
                <button type="button" onclick="AnkiDojo.rateCard(3)" class="p-2.5 rounded-lg bg-emeraldPulse/15 hover:bg-emeraldPulse hover:text-obsidian text-emeraldPulse border border-emeraldPulse/40 transition cursor-pointer flex flex-col items-center">
                  <span class="text-xs font-bold">3 · Good</span>
                  <span class="text-[10px] font-mono opacity-85">${goodInt} · +${goodXp} XP · +HP</span>
                </button>
                <button type="button" onclick="AnkiDojo.rateCard(4)" class="p-2.5 rounded-lg bg-podcastViolet/20 hover:bg-podcastViolet hover:text-white text-purple-300 border border-podcastViolet/40 transition cursor-pointer flex flex-col items-center">
                  <span class="text-xs font-bold">4 · Easy</span>
                  <span class="text-[10px] font-mono opacity-85">${easyInt} · +${easyXp} XP · ++HP</span>
                </button>
              </div>
            </div>
          `}
        </div>
      </div>
    `;
  }

  function switchManageTab(tab) {
    uiState.manageTab = tab;
    const decksPanel = document.getElementById('anki-panel-decks');
    const browsePanel = document.getElementById('anki-panel-browse');
    const btnDecks = document.getElementById('anki-tab-decks');
    const btnBrowse = document.getElementById('anki-tab-browse');
    if (decksPanel) decksPanel.classList.toggle('hidden', tab !== 'decks');
    if (browsePanel) browsePanel.classList.toggle('hidden', tab !== 'browse');
    if (btnDecks) {
      btnDecks.className = tab === 'decks'
        ? 'px-2.5 py-1 rounded text-[11px] font-semibold bg-emeraldPulse/20 text-emeraldPulse border border-emeraldPulse/40 cursor-pointer'
        : 'px-2.5 py-1 rounded text-[11px] font-medium text-gray-400 hover:text-white cursor-pointer';
    }
    if (btnBrowse) {
      btnBrowse.className = tab === 'browse'
        ? 'px-2.5 py-1 rounded text-[11px] font-semibold bg-emeraldPulse/20 text-emeraldPulse border border-emeraldPulse/40 cursor-pointer'
        : 'px-2.5 py-1 rounded text-[11px] font-medium text-gray-400 hover:text-white cursor-pointer';
    }
    if (tab === 'browse') renderBrowseCards();
  }

  // ===========================================================================
  // LIVE NEWS -> CYBER MITIGATIONS & ETHICAL HACKING TOPIC PROFILES
  // ===========================================================================
  const LIVE_NEWS_TOPIC_PROFILES = [
    {
      key: 'ransomware',
      label: 'Ransomware & Extortion',
      pattern: /\b(ransomware|encrypt(?:ed|ion)|extortion|lockbit|akira|blackcat|qilin|clop|ransom|decryptor)\b/i,
      mitigation: 'Maintain 3-2-1 offline/immutable backups isolated from AD credentials, enable EDR Tamper Protection, and enforce least-privilege network segmentation.',
      mitigationDebrief: 'Isolating immutable backups from domain admin credentials and locking down EDR prevents ransomware operators from wiping recovery points or spreading laterally.',
      ethicalHacking: 'Conduct an authorized purple-team lateral movement & backup-isolation test (checking SMB/AD paths, privileged tiering, and EDR tamper detection alerts).',
      ethicalHackingDebrief: 'Ethical hackers validate ransomware resilience safely by mapping AD lateral paths and verifying whether compromised admin accounts can reach or erase backup targets.',
      tags: ['Ransomware', 'T1486', 'Resilience']
    },
    {
      key: 'phishing-identity',
      label: 'Phishing & Identity Compromise',
      pattern: /\b(phish(?:ing)?|spear.?phish|credential|account takeover|mfa|aitm|token theft|oauth|sso|session hijack|infostealer|stealer|password)\b/i,
      mitigation: 'Enforce phishing-resistant FIDO2/WebAuthn passkeys bound to TLS origin, Continuous Access Evaluation (CAE), and Conditional Access token protection.',
      mitigationDebrief: 'Origin-bound FIDO2 passkeys defeat AiTM reverse-proxy phishing kits, while CAE and token binding revoke stolen session cookies rapidly.',
      ethicalHacking: 'Run an authorized phishing & AiTM resilience assessment (e.g., GoPhish / scoped proxy test) plus an OAuth app-consent and password-spraying audit.',
      ethicalHackingDebrief: 'Authorized identity testing verifies whether MFA resists session-cookie capture and uncovers overly permissive third-party OAuth grants or weak lockout policies.',
      tags: ['Identity', 'FIDO2', 'T1566']
    },
    {
      key: 'supply-chain',
      label: 'Software Supply Chain',
      pattern: /\b(supply.?chain|npm|pypi|package|dependency|malicious library|third.?party|cdn|script hijack|skimmer|magecart|ci\/cd|github action|open.?source)\b/i,
      mitigation: 'Enforce Subresource Integrity (SRI) hashes, pinned lockfile checksums, strict Content-Security-Policy (CSP), SBOM verification, and least-privilege CI/CD tokens.',
      mitigationDebrief: 'SRI and strict CSP stop tampered third-party scripts in browsers, while pinned dependency hashes and scoped CI/CD tokens limit malicious package blasts.',
      ethicalHacking: 'Audit CI/CD pipeline permissions, test for dependency confusion/typosquatting exposure, and verify whether browser CSP/SRI headers block unauthorized third-party scripts.',
      ethicalHackingDebrief: 'Ethical hackers inspect package manifests, build runners, and frontend CSP/SRI policies to prove whether a compromised upstream dependency can execute arbitrary code.',
      tags: ['Supply-Chain', 'T1195.002', 'SRI-CSP']
    },
    {
      key: 'edge-vpn-router',
      label: 'Perimeter / Edge Appliance',
      pattern: /\b(vpn|firewall|router|citrix|netscaler|ivanti|fortinet|fortigate|palo alto|pan-os|cisco|edge device|appliance|web shell|orb|gateway)\b/i,
      mitigation: 'Apply out-of-band perimeter patches within 48 hours, revoke all active VPN/gateway sessions, run File Integrity Monitoring (FIM) for web shells, and restrict WAN admin ports.',
      mitigationDebrief: 'Patching alone does not evict attackers on edge appliances; NCSC guidance requires terminating active sessions/tokens and sweeping webroots for persistent web shells.',
      ethicalHacking: 'Perform authorized external perimeter discovery (Nmap SYN scan `-sS`, service banner fingerprinting) and verify exposed management interfaces and patch levels.',
      ethicalHackingDebrief: 'External pentesting identifies forgotten VPN/firewall portals, outdated edge firmware, and exposed admin panels before opportunistic scanners exploit them.',
      tags: ['Edge-Security', 'T1190', 'T1505.003']
    },
    {
      key: 'rce-zeroday-cve',
      label: 'Zero-Day / RCE Exploitation',
      pattern: /\b(zero.?day|0-day|rce|remote code execution|cve-\d{4}-\d+|critical flaw|unauthenticated|exploit(?:ed|ation)?|command injection|deseriali[sz]ation|memory corruption|buffer overflow|patch)\b/i,
      mitigation: 'Execute the NCSC 48-hour emergency / 14-day Cyber Essentials patching SLA, deploy WAF/Snort 3 virtual patching, and block web/app workers from spawning OS shells via ASR.',
      mitigationDebrief: 'Rapid patching closes the root flaw, while IPS/WAF virtual patches and Attack Surface Reduction (ASR) rules contain exploitation attempts during the patch window.',
      ethicalHacking: 'Use authorized version fingerprinting and safe non-destructive proof-of-concept validation (e.g., Nuclei templates / Burp Repeater) to confirm exposure across external assets.',
      ethicalHackingDebrief: 'Pentesters verify true exploitability safely without causing disruption, separating noisy banner-only scanner hits from genuinely vulnerable production endpoints.',
      tags: ['Zero-Day', 'RCE', 'Patch-SLA']
    },
    {
      key: 'data-breach-gdpr',
      label: 'Data Breach & Exfiltration',
      pattern: /\b(data breach|leaked|exfiltrat|stolen data|customer data|pii|ico|gdpr|fine|regulator|database|snowflake|s3 bucket|exposed records)\b/i,
      mitigation: 'Enforce strict cloud/database egress DLP and network allowlists, encrypt sensitive PII at rest/in transit, and activate UK GDPR 72-hour ICO breach notification procedures.',
      mitigationDebrief: 'Limiting bulk query/egress channels stops silent data theft, while UK GDPR Article 33 requires notifying the ICO within 72 hours of becoming aware of a high-risk breach.',
      ethicalHacking: 'Test API endpoints for IDOR/BOLA object-authorization bypasses in Burp Suite and audit cloud storage buckets/data warehouses for overly broad public or IAM access.',
      ethicalHackingDebrief: 'Ethical hackers uncover unintended data-exposure paths by swapping object identifiers across test accounts and auditing cloud IAM/bucket policies.',
      tags: ['Data-Breach', 'ICO', 'UK-GDPR']
    },
    {
      key: 'web-app-sqli-xss',
      label: 'Web App & API Exploitation',
      pattern: /\b(sql injection|sqli|xss|cross-site|csrf|ssrf|authentication bypass|idor|api|wordpress|plugin|php|web app|browser|chrome|firefox|safari)\b/i,
      mitigation: 'Use parameterized queries, context-aware output encoding with strict nonced CSP, server-side object authorization checks, and IMDSv2/SSRF egress IP filtering.',
      mitigationDebrief: 'Eliminating injection and broken authorization at the code and API layer prevents attackers from pivoting from web bugs into databases or cloud metadata.',
      ethicalHacking: 'Run Burp Suite Repeater/Intruder authorization checks, `ffuf`/`gobuster` hidden-endpoint fuzzing, and safe SSRF/injection validation against staging or scoped targets.',
      ethicalHackingDebrief: 'Structured web pentesting combines content discovery (`ffuf`) with manual logic and access-control testing in Burp Suite to catch flaws automated scanners miss.',
      tags: ['Web-AppSec', 'OWASP', 'Burp-Suite']
    },
    {
      key: 'active-directory-priv',
      label: 'Windows / AD & Privilege Escalation',
      pattern: /\b(active directory|kerberos|ldap|ntlm|smb|rdp|lateral movement|privilege escalation|kernel|driver|lsass|domain admin|windows|linux|sudo|root)\b/i,
      mitigation: 'Enable Credential Guard + RunAsPPL for LSASS, enforce mandatory SMB Signing, migrate service accounts to gMSA with AES-256 Kerberos, and apply LAPS + tiered admin.',
      mitigationDebrief: 'Hardening LSASS, SMB signing, and Kerberos service accounts breaks the most common internal privilege-escalation and lateral-movement chains.',
      ethicalHacking: 'Graph AD attack paths with BloodHound/SharpHound, check for Kerberoastable SPNs and LLMNR/NBT-NS (Responder), and audit local PrivEsc (`whoami /priv`, `sudo -l`, SUID).',
      ethicalHackingDebrief: 'Internal red-team enumeration reveals misconfigured ACLs, token privileges (`SeImpersonatePrivilege`), and sudo/SUID flaws before adversaries chain them to Domain Admin or root.',
      tags: ['PrivEsc', 'Active-Directory', 'BloodHound']
    },
    {
      key: 'ai-llm',
      label: 'AI & LLM Security',
      pattern: /\b(ai|llm|chatbot|copilot|prompt injection|deepfake|generative ai|agentic|model|openai|anthropic|gemini)\b/i,
      mitigation: 'Enforce strict least-privilege separation on LLM tool calls, require human approval for sensitive actions, and sanitize external markdown/URL rendering per NCSC Secure AI guidance.',
      mitigationDebrief: 'System prompts alone cannot stop adversarial prompt injection; security must be enforced architecturally at tool-execution boundaries and output renderers.',
      ethicalHacking: 'Perform authorized AI red-teaming using direct and indirect prompt-injection payloads, tool-scope boundary tests, and markdown/webhook data-exfiltration probes.',
      ethicalHackingDebrief: 'AI ethical hacking tests whether untrusted documents or emails can hijack an assistant’s tools or exfiltrate confidential context.',
      tags: ['AI-Security', 'T1656', 'NCSC']
    },
    {
      key: 'ddos-availability',
      label: 'DDoS & Availability Disruption',
      pattern: /\b(ddos|denial.?of.?service|botnet|disruption|outage|black sky|flood|availability)\b/i,
      mitigation: 'Deploy upstream anycast DDoS scrubbing, enforce perimeter rate-limiting and malformed-packet filtering, hide origin server IPs behind CDN/WAF, and test FCA SYSC 15A failover.',
      mitigationDebrief: 'Masking origin IPs and absorbing volumetric traffic upstream preserves service availability during coordinated botnet floods.',
      ethicalHacking: 'Audit DNS history, SSL certificates, and HTTP headers for origin-IP leaks that bypass WAF/DDoS protection, and validate rate-limiting controls safely within scope.',
      ethicalHackingDebrief: 'Ethical hackers check whether attackers can discover the direct origin IP behind a CDN/WAF and strike unshielded infrastructure directly.',
      tags: ['DDoS', 'T1498', 'Availability']
    },
    {
      key: 'malware-c2-edr',
      label: 'Malware, C2 & Defense Impairment',
      pattern: /\b(malware|trojan|rat|backdoor|spyware|c2|command.?and.?control|edr|defender|antivirus|loader|rootkit|beacon|apt|espionage|threat actor|hacker group)\b/i,
      mitigation: 'Enforce WDAC/AppLocker code-signing allowlists, enable EDR Tamper Protection with sensor-health P1 alerts, and inspect/block anomalous outbound C2/DNS egress traffic.',
      mitigationDebrief: 'Application allowlisting blocks unauthorized loaders, while tamper-protected EDR and strict egress inspection catch C2 beaconing and defense-impairment attempts.',
      ethicalHacking: 'Execute scoped purple-team adversary emulation (Atomic Red Team / LOLBin checks) and egress-filtering tests to verify SIEM/EDR detection coverage.',
      ethicalHackingDebrief: 'Adversary emulation tests whether real SOC alerts fire on masqueraded binaries, LOLBins, and outbound C2 channels—turning threat intel into verified detections.',
      tags: ['Malware', 'C2', 'T1562.001']
    },
    {
      key: 'ot-ics-cni',
      label: 'OT / ICS & Critical Infrastructure',
      pattern: /\b(scada|ics|ot|plc|modbus|critical infrastructure|cni|grid|water|hospital|nhs|energy|telecom|aviation|rail|manufacturing|cold.?chain)\b/i,
      mitigation: 'Implement NCSC CAF Objective B IT/OT network segmentation, unidirectional gateways/air-gaps, physical safety cutoffs, and passive OT deep-packet anomaly monitoring.',
      mitigationDebrief: 'Separating industrial control networks from corporate IT and monitoring unauthorized PLC/HMI write commands prevents cyber incidents from causing physical-world disruption.',
      ethicalHacking: 'Perform passive OT network visibility reviews and test IT-to-OT jump-host segmentation/pivoting boundaries (without sending intrusive active scans to fragile PLCs).',
      ethicalHackingDebrief: 'Ethical hacking in OT/ICS environments emphasizes safe, non-disruptive segmentation testing and passive protocol inspection so safety-critical controllers stay stable.',
      tags: ['OT-ICS', 'CNI', 'T0836']
    }
  ];

  // ===========================================================================
  // CYBER KNOWLEDGE HEALTH BAR — LIVE NEWS, MITIGATIONS & ETHICAL HACKING QUIZ
  // ===========================================================================
  function matchNewsTopicProfile(story) {
    const hay = `${story.title || ''} ${story.summary || ''} ${(story.techniques || []).join(' ')} ${(story.linkedCves || []).join(' ')}`;
    for (const profile of LIVE_NEWS_TOPIC_PROFILES) {
      if (profile.pattern.test(hay)) return profile;
    }
    return {
      key: 'general-cti',
      label: 'Threat Intel Triage',
      mitigation: 'Cross-check affected assets against your software inventory, apply NCSC Cyber Essentials 14-day patching SLAs, enforce FIDO2 MFA, and update SIEM/IDS detections.',
      mitigationDebrief: 'ISO 27001 Annex A.5.7 & NCSC guidance turn breaking threat intelligence into rapid asset-exposure checks, patching, and detection updates.',
      ethicalHacking: 'Run authorized External Attack Surface Management (EASM) and passive OSINT enumeration (DNS, CT logs, exposed services) to verify whether your organization is exposed.',
      ethicalHackingDebrief: 'Ethical hackers start with passive OSINT and EASM scoping to confirm whether newly reported threats apply to internet-facing assets before deeper testing.',
      tags: ['Threat-Intel', 'NCSC', 'EASM']
    };
  }

  function pickNewsDistractors(excludeKey, field, seedIndex) {
    const others = LIVE_NEWS_TOPIC_PROFILES.filter(p => p.key !== excludeKey);
    const out = [];
    for (let step = 0; out.length < 3 && step < others.length; step++) {
      const cand = others[(seedIndex + step * 3) % others.length];
      if (cand && cand[field] && !out.includes(cand[field])) {
        out.push(cand[field]);
      }
    }
    return out;
  }

  function buildLiveNewsQuizQuestions() {
    if (typeof INTEL_FEED === 'undefined' || !Array.isArray(INTEL_FEED) || !INTEL_FEED.length) {
      return [];
    }
    const latestStories = INTEL_FEED
      .filter(item => item && item.title)
      .slice(0, 18);

    const questions = [];
    latestStories.forEach((story, idx) => {
      const profile = matchNewsTopicProfile(story);
      const outlet = story.outlet || story.source || 'Live Feed';
      const dateStr = story.date && story.date !== 'Date unavailable' ? story.date : 'Latest';
      const shortHeadline = story.title.length > 135 ? `${story.title.slice(0, 132).trim()}…` : story.title;
      const cveNote = (story.linkedCves && story.linkedCves.length) ? ` (${story.linkedCves.slice(0, 2).join(', ')})` : '';
      const ttpNote = (story.techniques && story.techniques.length) ? ` [ATT&CK: ${story.techniques.slice(0, 3).join(', ')}]` : '';

      // Enrich mitigation text with mapped ATT&CK technique SLA when available
      let mitigationCorrect = profile.mitigation;
      let mitigationExplain = `${profile.mitigationDebrief} Story context: "${shortHeadline}" (${outlet}, ${dateStr}).`;
      if (story.techniques && story.techniques.length && typeof TECHNIQUES_V20 !== 'undefined') {
        const primaryTech = TECHNIQUES_V20.find(t => t.id === story.techniques[0]);
        if (primaryTech && primaryTech.mitigations && primaryTech.mitigations.ncscSla) {
          mitigationExplain = `${profile.mitigationDebrief} Mapped ${primaryTech.id} (${primaryTech.name}) control: ${primaryTech.mitigations.ncscSla}`;
        }
      }

      const newsMeta = {
        id: story.id,
        outlet,
        date: dateStr,
        title: story.title,
        url: story.url || '',
        severity: story.severity || 'Medium',
        techniques: story.techniques || [],
        linkedCves: story.linkedCves || []
      };

      // 1. Live News -> Cybersecurity Mitigation Question
      const mitDistractors = pickNewsDistractors(profile.key, 'mitigation', idx);
      if (mitDistractors.length === 3) {
        questions.push({
          id: `hc-news-mit-${story.id}`,
          category: 'mitigation',
          isLiveNews: true,
          newsMeta,
          topic: `${outlet} · ${profile.label}`,
          prompt: `Based on latest ${outlet} news${cveNote}${ttpNote}: "${shortHeadline}" — which cybersecurity mitigation directly defends against this threat?`,
          options: [mitigationCorrect, ...mitDistractors],
          correctIndex: 0,
          explanation: mitigationExplain,
          tags: ['Live-News', 'Mitigation', outlet.replace(/\s+/g, '-'), ...(story.techniques || []).slice(0, 2), ...profile.tags.slice(0, 2)]
        });
      }

      // 2. Live News -> Ethical Hacking Technique Question
      const ehDistractors = pickNewsDistractors(profile.key, 'ethicalHacking', idx + 2);
      if (ehDistractors.length === 3) {
        questions.push({
          id: `hc-news-eh-${story.id}`,
          category: 'ethical-hacking',
          isLiveNews: true,
          newsMeta,
          topic: `${outlet} · ${profile.label}`,
          prompt: `In response to the latest ${outlet} report${cveNote}: "${shortHeadline}" — which authorized ethical hacking technique best tests whether your environment is exposed?`,
          options: [profile.ethicalHacking, ...ehDistractors],
          correctIndex: 0,
          explanation: `${profile.ethicalHackingDebrief} Story context: "${shortHeadline}" (${outlet}, ${dateStr}).`,
          tags: ['Live-News', 'Ethical-Hacking', outlet.replace(/\s+/g, '-'), ...(story.techniques || []).slice(0, 2), ...profile.tags.slice(0, 2)]
        });
      }
    });

    return questions;
  }

  function buildDynamicMitreQuizQuestions() {
    if (typeof TECHNIQUES_V20 === 'undefined' || !Array.isArray(TECHNIQUES_V20) || TECHNIQUES_V20.length < 4) {
      return [];
    }
    const eligible = TECHNIQUES_V20.filter(t => t.mitigations && t.mitigations.ncscSla);
    if (eligible.length < 4) return [];

    return eligible.slice(0, 8).map((tech, idx) => {
      const distractors = [];
      for (let step = 1; distractors.length < 3 && step < eligible.length; step++) {
        const cand = eligible[(idx + step * 3) % eligible.length];
        if (cand.id !== tech.id && cand.mitigations.ncscSla !== tech.mitigations.ncscSla && !distractors.includes(cand.mitigations.ncscSla)) {
          distractors.push(cand.mitigations.ncscSla);
        }
      }
      if (distractors.length < 3) return null;
      return {
        id: `hc-mitre-${tech.id}`,
        category: 'mitigation',
        isLiveNews: false,
        topic: `MITRE ATT&CK® ${tech.id} Mitigation`,
        prompt: `Threat intel indicates active use of ${tech.id} (${tech.name}). Which NCSC / SOC mitigation directly addresses this technique?`,
        options: [tech.mitigations.ncscSla, ...distractors],
        correctIndex: 0,
        explanation: `${tech.id} (${tech.name}): ${tech.description} Detection: ${tech.detection}`,
        tags: ['Mitigation', tech.id, tech.tactic]
      };
    }).filter(Boolean);
  }

  function getHealthQuizPool(category = uiState.quizCategory) {
    const liveNewsQuestions = buildLiveNewsQuizQuestions();
    const coreQuestions = [...HEALTH_CHECK_BANK, ...buildDynamicMitreQuizQuestions()];

    const filterByCat = list => {
      if (category === 'mitigation') return list.filter(q => q.category === 'mitigation');
      if (category === 'ethical-hacking') return list.filter(q => q.category === 'ethical-hacking');
      return list;
    };

    const filteredLive = filterByCat(liveNewsQuestions);
    // Prioritize latest live news questions whenever live feeds are loaded!
    if (filteredLive.length > 0) {
      return { primary: filteredLive, fallback: filterByCat(coreQuestions), liveCount: liveNewsQuestions.length };
    }
    return { primary: filterByCat(coreQuestions), fallback: [], liveCount: 0 };
  }

  function drawNextHealthQuestion(forceDifferentFromId = null) {
    const { primary, fallback } = getHealthQuizPool(uiState.quizCategory);
    const allPool = [...primary, ...fallback];
    if (!allPool.length) {
      uiState.quizCurrent = null;
      return null;
    }
    const recent = new Set(ankiStore?.profile?.healthQuizRecentIds || []);
    if (forceDifferentFromId) recent.add(forceDifferentFromId);

    // Always draw from fresh (unseen) live news questions first
    let candidates = primary.filter(q => !recent.has(q.id));
    if (!candidates.length) {
      candidates = primary.filter(q => q.id !== forceDifferentFromId);
    }
    if (!candidates.length) {
      candidates = allPool.filter(q => !recent.has(q.id));
    }
    if (!candidates.length) {
      candidates = allPool.filter(q => q.id !== forceDifferentFromId);
    }
    if (!candidates.length) candidates = allPool;

    // Prefer newest stories (top half of candidates) while still keeping variety
    const topSlice = candidates.slice(0, Math.min(candidates.length, 6));
    const picked = topSlice[Math.floor(Math.random() * topSlice.length)];

    // Shuffle options while tracking where correctIndex moves
    const indexed = picked.options.map((text, idx) => ({ text, isCorrect: idx === picked.correctIndex }));
    for (let i = indexed.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
    }

    uiState.quizCurrent = {
      question: picked,
      shuffledOptions: indexed.map(x => x.text),
      correctIdx: indexed.findIndex(x => x.isCorrect),
      answeredIdx: null,
      savedToAnki: false
    };
    return uiState.quizCurrent;
  }

  function onLiveNewsUpdated() {
    if (!ankiStore) return;
    const liveQuestions = buildLiveNewsQuizQuestions();
    if (!liveQuestions.length) {
      renderHealthQuiz();
      return;
    }
    // If current question isn't a live news question yet and hasn't been answered, auto-upgrade it to a fresh Latest News question!
    if (!uiState.quizCurrent || (!uiState.quizCurrent.question.isLiveNews && uiState.quizCurrent.answeredIdx === null)) {
      drawNextHealthQuestion();
    }
    renderHealthQuiz();
  }

  function setHealthQuizCategory(category) {
    uiState.quizCategory = ['all', 'mitigation', 'ethical-hacking'].includes(category) ? category : 'all';
    uiState.quizOpen = true;
    drawNextHealthQuestion(uiState.quizCurrent?.question?.id || null);
    renderHealthQuiz();
  }

  function toggleHealthQuizOpen() {
    uiState.quizOpen = !uiState.quizOpen;
    if (uiState.quizOpen && !uiState.quizCurrent) {
      drawNextHealthQuestion();
    }
    renderHealthQuiz();
  }

  function nextHealthQuizQuestion() {
    uiState.quizOpen = true;
    drawNextHealthQuestion(uiState.quizCurrent?.question?.id || null);
    renderHealthQuiz();
  }

  function answerHealthQuiz(optionIdx) {
    if (!uiState.quizCurrent || uiState.quizCurrent.answeredIdx !== null) return;

    const current = uiState.quizCurrent;
    const isCorrect = optionIdx === current.correctIdx;
    current.answeredIdx = optionIdx;

    const p = ankiStore.profile;
    const today = getTodayKey();
    const prevRank = getRankInfo(p.xp).current.hex;
    const prevHealth = computeKnowledgeHealth().score;

    if (!p.dailyHistory[today]) {
      p.dailyHistory[today] = { reviews: 0, xp: 0, correct: 0, goalBonusAwarded: false };
    }

    // Update streak on quiz activity too
    if (p.lastStudyDate !== today) {
      const gap = p.lastStudyDate ? daysBetweenDateKeys(p.lastStudyDate, today) : 999;
      p.streak = gap === 1 ? (p.streak || 0) + 1 : 1;
      p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
      p.lastStudyDate = today;
    }

    p.healthQuizTotal = (p.healthQuizTotal || 0) + 1;
    p.totalReviews = (p.totalReviews || 0) + 1;
    p.healthQuizRecentIds = [...(p.healthQuizRecentIds || []).filter(id => id !== current.question.id), current.question.id].slice(-12);

    let earnedXp = 5;
    if (isCorrect) {
      p.healthQuizCorrect = (p.healthQuizCorrect || 0) + 1;
      p.totalCorrect = (p.totalCorrect || 0) + 1;
      p.healthQuizStreak = (p.healthQuizStreak || 0) + 1;
      if (current.question.category === 'mitigation') {
        p.healthQuizMitigationCorrect = (p.healthQuizMitigationCorrect || 0) + 1;
      } else {
        p.healthQuizEthHackCorrect = (p.healthQuizEthHackCorrect || 0) + 1;
      }
      p.combo = (p.combo || 0) + 1;
      p.bestCombo = Math.max(p.bestCombo || 0, p.combo);
      earnedXp = Math.round(30 * getComboMultiplier(p.combo));
      const healAmount = p.healthQuizStreak >= 3 ? 8 : 6;
      p.healthDelta = Math.max(-25, Math.min(12, (Number(p.healthDelta) || 0) + healAmount));
    } else {
      p.healthQuizStreak = 0;
      p.combo = 0;
      p.healthDelta = Math.max(-25, Math.min(12, (Number(p.healthDelta) || 0) - 6));
    }

    p.xp = (p.xp || 0) + earnedXp;
    const dHist = p.dailyHistory[today];
    dHist.reviews += 1;
    dHist.xp += earnedXp;
    if (isCorrect) dHist.correct += 1;

    let bonusXp = 0;
    if (!dHist.goalBonusAwarded && dHist.reviews >= (p.dailyGoal || 10)) {
      dHist.goalBonusAwarded = true;
      bonusXp = 100;
      p.xp += bonusXp;
      dHist.xp += bonusXp;
      notify('Daily Cyber Mission Complete! +100 Bonus XP & Daily Knowledge Shield Activated.');
    }

    const newHealth = computeKnowledgeHealth().score;
    const hpDiff = newHealth - prevHealth;
    const newRank = getRankInfo(p.xp).current;

    uiState.quizLastResult = { isCorrect, xp: earnedXp + bonusXp, hpDiff };

    if (newRank.hex !== prevRank) {
      notify(`RANK UP! Promoted to [${newRank.hex}] ${newRank.title} (${p.xp.toLocaleString()} XP)`);
    }

    evaluateBadges(newHealth);
    saveStore();
    renderGlobalHud();
    renderProfileAndHealth();
    renderHealthQuiz();
    flashFeedbackAnimation(isCorrect ? 3 : 1, earnedXp + bonusXp, hpDiff);
  }

  function saveHealthQuizToAnki() {
    if (!uiState.quizCurrent) return;
    const q = uiState.quizCurrent.question;
    const correctAnswer = uiState.quizCurrent.shuffledOptions[uiState.quizCurrent.correctIdx];
    createCardFromThreatIntel({
      front: `<b>[${escapeText(q.topic)}]</b><br>${escapeText(q.prompt)}`,
      back: `<b>Best Answer:</b> ${escapeText(correctAnswer)}<br><br><b>Debrief:</b> ${escapeText(q.explanation)}`,
      tags: q.tags || [q.category],
      label: q.topic
    });
    uiState.quizCurrent.savedToAnki = true;
    renderHealthQuiz();
  }

  function renderHealthQuiz() {
    const container = document.getElementById('anki-health-quiz-body');
    const toggleBtn = document.getElementById('anki-health-quiz-toggle');
    const statsEl = document.getElementById('anki-health-quiz-stats');
    if (!container) return;

    const p = ankiStore.profile;
    const liveStoriesCount = (typeof INTEL_FEED !== 'undefined' && Array.isArray(INTEL_FEED)) ? INTEL_FEED.length : 0;
    if (statsEl) {
      const total = p.healthQuizTotal || 0;
      const correct = p.healthQuizCorrect || 0;
      const syncTag = liveStoriesCount > 0 ? `Live: ${liveStoriesCount} stories` : 'Syncing live news…';
      statsEl.textContent = total > 0
        ? `${syncTag} · ${correct}/${total} passed`
        : `${syncTag} · +30 PTS & +HP`;
    }
    if (toggleBtn) {
      toggleBtn.textContent = uiState.quizOpen ? 'Hide Check ▲' : 'Open Health Check ▼';
    }

    // Update category pill styles
    document.querySelectorAll('.health-quiz-cat-btn').forEach(btn => {
      const active = btn.dataset.hqcat === uiState.quizCategory;
      btn.className = active
        ? 'health-quiz-cat-btn px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emeraldPulse/20 text-emeraldPulse border border-emeraldPulse/45 cursor-pointer'
        : 'health-quiz-cat-btn px-2 py-0.5 rounded text-[10px] font-mono text-gray-400 hover:text-white bg-obsidian border border-borderDark cursor-pointer';
    });

    if (!uiState.quizOpen) {
      container.classList.add('hidden');
      return;
    }
    container.classList.remove('hidden');

    const current = uiState.quizCurrent || drawNextHealthQuestion();
    if (!current) {
      container.innerHTML = `<div class="text-xs text-gray-400 font-mono">No Health Check questions available for this filter.</div>`;
      return;
    }

    const q = current.question;
    const isMit = q.category === 'mitigation';
    const catBadge = isMit
      ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-cyanAlert/15 text-cyanAlert border border-cyanAlert/40">🛡️ CYBER MITIGATION</span>'
      : '<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-podcastViolet/20 text-purple-300 border border-podcastViolet/40">⚔️ ETHICAL HACKING</span>';

    const answered = current.answeredIdx !== null;
    const letters = ['A', 'B', 'C', 'D'];

    const optionsHtml = current.shuffledOptions.map((optText, idx) => {
      let cls = 'bg-obsidian hover:bg-slateSurface border-borderDark hover:border-emeraldPulse/50 text-gray-200 cursor-pointer';
      let icon = `<span class="w-5 h-5 rounded bg-charcoal border border-borderDark text-[10px] font-mono font-bold text-gray-400 flex items-center justify-center shrink-0">${letters[idx]}</span>`;

      if (answered) {
        if (idx === current.correctIdx) {
          cls = 'bg-emeraldPulse/15 border-emeraldPulse text-white cursor-default';
          icon = `<span class="w-5 h-5 rounded bg-emeraldPulse text-obsidian text-[10px] font-mono font-extrabold flex items-center justify-center shrink-0">✓</span>`;
        } else if (idx === current.answeredIdx) {
          cls = 'bg-crimsonAlert/15 border-crimsonAlert text-rose-200 cursor-default';
          icon = `<span class="w-5 h-5 rounded bg-crimsonAlert text-white text-[10px] font-mono font-extrabold flex items-center justify-center shrink-0">✕</span>`;
        } else {
          cls = 'bg-obsidian/60 border-borderDark text-gray-500 opacity-60 cursor-default';
        }
      }

      return `
        <button
          type="button"
          ${answered ? 'disabled' : `onclick="AnkiDojo.answerHealthQuiz(${idx})"`}
          class="w-full text-left p-2.5 rounded-lg border transition flex items-start gap-2.5 text-xs leading-snug ${cls}"
        >
          ${icon}
          <span class="flex-1">${escapeText(optText)}</span>
        </button>
      `;
    }).join('');

    let debriefHtml = '';
    if (answered) {
      const wasRight = current.answeredIdx === current.correctIdx;
      const res = uiState.quizLastResult;
      const hpStr = res ? (res.hpDiff > 0 ? `+${res.hpDiff}% HP` : res.hpDiff < 0 ? `${res.hpDiff}% HP` : 'HP Full') : '';
      debriefHtml = `
        <div class="p-3 rounded-lg border text-xs space-y-2 animate-fade-in ${wasRight ? 'bg-emeraldPulse/10 border-emeraldPulse/40' : 'bg-crimsonAlert/10 border-crimsonAlert/40'}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-mono font-bold ${wasRight ? 'text-emeraldPulse' : 'text-crimsonAlert'}">
              ${wasRight ? '✓ VERIFIED — KNOWLEDGE FORTIFIED' : '✕ VULNERABILITY DETECTED — REVIEW MITIGATION'}
            </span>
            ${res ? `<span class="font-mono text-[11px] font-bold text-white">+${res.xp} PTS · ${hpStr}</span>` : ''}
          </div>
          <p class="text-gray-200 leading-relaxed">${escapeText(q.explanation)}</p>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onclick="AnkiDojo.saveHealthQuizToAnki()"
              ${current.savedToAnki ? 'disabled' : ''}
              class="px-2.5 py-1.5 rounded text-[11px] font-semibold border transition cursor-pointer ${current.savedToAnki
                ? 'bg-slateSurface text-gray-400 border-borderDark cursor-default'
                : 'bg-obsidian hover:bg-emeraldPulse/20 text-emeraldPulse border-emeraldPulse/40'}"
            >
              ${current.savedToAnki ? '✓ Saved to Anki Deck' : '+ Save to Anki Deck (+10 XP)'}
            </button>
            <button
              type="button"
              onclick="AnkiDojo.nextHealthQuiz()"
              class="px-3 py-1.5 rounded text-[11px] font-bold bg-emeraldPulse hover:bg-cyanAlert text-obsidian transition cursor-pointer"
            >
              Next Health Check →
            </button>
          </div>
        </div>
      `;
    }

    const newsBannerHtml = q.isLiveNews && q.newsMeta ? `
      <div class="p-2.5 rounded-lg bg-obsidian border border-newsRose/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[9px] font-bold bg-newsRose/15 text-rose-300 border border-newsRose/40 shrink-0">
            <span class="w-1.5 h-1.5 rounded-full bg-newsRose animate-pulse"></span>
            LATEST NEWS
          </span>
          <span class="font-mono text-[10px] font-bold text-white">${escapeText(q.newsMeta.outlet)}</span>
          <span class="font-mono text-[10px] text-gray-500">· ${escapeText(q.newsMeta.date)}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onclick="if (typeof openIntelInspector === 'function') openIntelInspector('${escapeText(q.newsMeta.id)}')"
            class="text-[10px] font-mono text-emeraldPulse hover:underline cursor-pointer"
          >
            Inspect Story
          </button>
          ${q.newsMeta.url ? `<a href="${escapeText(q.newsMeta.url)}" target="_blank" rel="noopener noreferrer" class="text-[10px] font-mono text-cyanAlert hover:underline">Source ↗</a>` : ''}
        </div>
      </div>
    ` : '';

    container.innerHTML = `
      <div class="space-y-2.5">
        ${newsBannerHtml}
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            ${catBadge}
            <span class="text-[10px] font-mono text-gray-400">${escapeText(q.topic)}</span>
          </div>
          ${!answered ? `<button type="button" onclick="AnkiDojo.nextHealthQuiz()" class="text-[10px] font-mono text-gray-400 hover:text-white cursor-pointer">Next News Q ↻</button>` : ''}
        </div>
        <p class="text-xs sm:text-[13px] font-semibold text-white leading-snug">
          ${escapeText(q.prompt)}
        </p>
        <div class="grid grid-cols-1 gap-1.5">
          ${optionsHtml}
        </div>
        ${debriefHtml}
      </div>
    `;
  }

  function renderAnkiWorkspace() {
    if (!ankiStore) return;
    renderGlobalHud();
    renderProfileAndHealth();
    renderHealthQuiz();
    renderDeckList();
    if (uiState.manageTab === 'browse') renderBrowseCards();
    renderStudyCard();
  }

  // ===========================================================================
  // EVENT WIRING (FILE DROPZONE, KEYBOARD SHORTCUTS, FORM)
  // ===========================================================================
  function bindAnkiEvents() {
    // File input
    const fileInput = document.getElementById('anki-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (file) importAnkiFile(file);
        e.target.value = '';
      });
    }

    // Drag & Drop zone
    const dropzone = document.getElementById('anki-dropzone');
    if (dropzone) {
      ['dragenter', 'dragover'].forEach(evt => {
        dropzone.addEventListener(evt, e => {
          e.preventDefault();
          dropzone.classList.add('border-emeraldPulse', 'bg-emeraldPulse/10');
        });
      });
      ['dragleave', 'drop'].forEach(evt => {
        dropzone.addEventListener(evt, e => {
          e.preventDefault();
          dropzone.classList.remove('border-emeraldPulse', 'bg-emeraldPulse/10');
        });
      });
      dropzone.addEventListener('drop', e => {
        const file = e.dataTransfer?.files && e.dataTransfer.files[0];
        if (file) importAnkiFile(file);
      });
    }

    // Add card form
    const form = document.getElementById('anki-add-card-form');
    if (form) form.addEventListener('submit', addCustomAnkiCard);

    const deckSelect = document.getElementById('anki-new-card-deck');
    if (deckSelect) {
      deckSelect.addEventListener('change', () => {
        const newWrap = document.getElementById('anki-new-deck-wrap');
        if (newWrap) newWrap.classList.toggle('hidden', deckSelect.value !== '__new__');
      });
    }

    // Browse cards search
    const browseSearch = document.getElementById('anki-browse-search');
    if (browseSearch) {
      browseSearch.addEventListener('input', e => {
        uiState.browseQuery = e.target.value.trim();
        renderBrowseCards();
      });
    }

    // Keyboard shortcuts (Space to flip, 1-4 to rate when Anki section is visible and no input is focused)
    document.addEventListener('keydown', e => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      const modal = document.getElementById('anki-card-modal');
      if (modal && modal.open) return;

      const section = document.getElementById('section-anki');
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const inView = rect.top < window.innerHeight * 0.85 && rect.bottom > 100;
      if (!inView) return;

      if (e.code === 'Space') {
        e.preventDefault();
        flipAnkiCard();
      } else if (uiState.isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        rateAnkiCard(Number(e.key));
      }
    });
  }

  // Initialize on DOMContentLoaded
  document.addEventListener('DOMContentLoaded', () => {
    ankiStore = loadStore();
    evaluateBadges(computeKnowledgeHealth().score);
    saveStore();
    bindAnkiEvents();
    renderAnkiWorkspace();
  });

  // Public API for HTML onclicks & Threat-Feed Inspector integration
  window.AnkiDojo = {
    selectDeck: selectAnkiDeck,
    flipCard: flipAnkiCard,
    rateCard: rateAnkiCard,
    practiceAgain: enablePracticeMode,
    importFile: importAnkiFile,
    exportAnkiTxt: exportActiveDeckToAnkiTxt,
    exportBackupJson: exportFullBackupJson,
    openAddModal: openAnkiModal,
    closeAddModal: closeAnkiModal,
    deleteDeck: deleteAnkiDeck,
    deleteCard: deleteAnkiCard,
    resetProgress: resetAnkiProgress,
    switchManageTab: switchManageTab,
    createCardFromIntel: createCardFromThreatIntel,
    awardReconXp: awardThreatReconXp,
    getHealth: computeKnowledgeHealth,
    setHealthQuizCategory: setHealthQuizCategory,
    toggleHealthQuiz: toggleHealthQuizOpen,
    answerHealthQuiz: answerHealthQuiz,
    nextHealthQuiz: nextHealthQuizQuestion,
    saveHealthQuizToAnki: saveHealthQuizToAnki,
    onLiveNewsUpdated: onLiveNewsUpdated
  };
})();
