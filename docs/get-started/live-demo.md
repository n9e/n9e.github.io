# Nightingale Guided Live Demo Tour (No Sign-In)

Explore a pre-loaded public Nightingale instance — from live hosts, PromQL and log queries to firing alert rules, AI triage and notification routing — with no install or sign-in.

Last reviewed 2026-12-18

After this page you will have seen, on a running Nightingale instance, every stop an alert makes: the hosts and data sources it reads, ad-hoc metric and log queries, the rule that evaluates it, the firing event and AI root-cause triage it produces, and the pipelines and notification rules that deliver it.

## Open the demo[​](#open-the-demo "Direct link to Open the demo")

Open **[the live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=docs\&utm_content=live-demo)**. The link signs you in automatically with the shared read-only demo account — no username or password to enter.

Expected result: you land on **Home** in the **Live Monitoring Overview** workspace, showing 18 reporting hosts, the top 5 firing alerts (each with a one-click **Ask AI** triage button), pinned live dashboards, and a Nightingale AI prompt bar. Click **Show full product architecture & overview** in the workspace header if you want the full capability map. The demo runs the open-source edition, so every menu here is part of what you get from the [quick start](https://n9e.io/docs/get-started/quick-start.md).

The environment is shared by all visitors in read-only mode (write actions are disabled). Do not paste real passwords, webhook URLs, phone numbers or API keys into it.

## The tour[​](#the-tour "Direct link to The tour")

Jump in directly from the workspace cards on Home, or walk the left-hand menu in this order:

1. **Infrastructure → Hosts** and **Integrations → Data sources.** Click **Online Hosts (18/18)** on Home to view all reporting machines and open any host drawer for CPU, memory and filesystem details. Then open **Data sources** to inspect the two live stores pre-connected in this demo (Prometheus-compatible TSDB and VictoriaLogs) alongside the catalog of **12+ open-source data sources** Nightingale queries in place without moving data.

2. **Explorer → Metrics & Logs.**

   * **Metrics:** Opens with a live CPU graph already rendered. Click any **Quick try** chip (`Memory %`, `Disk %`, `Network In`, `HTTP Probe`) to switch PromQL queries in one click, or use **Ask AI for PromQL**. Alert rules evaluate the same query language, so any expression that graphs here works directly in a rule.
   * **Logs:** Click a **Quick try** LogsQL chip (`Errors & 5xx`, `Nginx Access`, `Orders & Payments`) to filter live VictoriaLogs entries and render the hit histogram.

3. **Alerting → Alert rules.** Use the **Currently Firing Rules** strip at the top (or select a `Demo-*` business group on the left) to open a live rule. Check three things: the query, the threshold for each severity (S1 / S2 / S3), and the evaluation duration that filters out brief spikes.

4. **Alerting → Active alerts** (and **Nightingale AI**). **Active alerts** are currently firing; **Historical alerts** retains every event, recovered ones included ([more on the two lists](https://n9e.io/docs/events/active-historical.md)). Open any alert to see its labels, trigger value and notification history, then click **Ask AI** to run context-aware root-cause analysis.

5. **Alerting → Event pipelines / Notification rules / Notification channels.** Events pass through **Event pipelines** for denoising, label enrichment or AI summarization before **Notification rules** route them to teams and media types. In **Notification channels**, click any built-in row (Flashduty, Slack/Webhook, Email, DingTalk) to preview its read-only delivery capabilities; **Message templates** defines how each notification is formatted.

6. **Dashboards.** Click any chip in the **Featured Live Dashboards** strip (`Host Metrics`, `HTTP Probes`, `MySQL`) to jump across business groups into live charts. If you already visualize in Grafana you can keep it — Nightingale dashboards are optional.

## Next[​](#next "Direct link to Next")

Click **Self-Host** in the top bar of the demo to copy a 5-minute **Docker Compose**, **Single Binary** or **Helm** command, or head straight to the [quick start](https://n9e.io/docs/get-started/quick-start.md) and [your first alert rule](https://n9e.io/docs/alerting/first-rule.md).
