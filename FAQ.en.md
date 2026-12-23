# Frequently asked questions

🇫🇷 [Français](FAQ.md) · 🇬🇧 English

This FAQ answers common questions about **TraCflux**. If your question is not covered here, open a [GitHub issue](https://github.com/ThierryClm/TraCflux/issues).

---

## About the project

### Why a web application rather than installable software?

For three reasons, in this order.

**Longevity.** A tool that runs in the browser does not depend on an operating system version, a system library or a licensed third-party component. It runs on Windows, macOS and Linux, and will keep doing so. That is a guarantee you owe your data as much as yourself: **a signal plan should be able to outlive the tool that created it** — which is also why TraCflux imports existing formats.

**Deployment.** Nothing to install, so nothing for an IT department to approve: you just open a page. In a local authority or an engineering consultancy, that alone often makes the difference between a tool people try and a tool they give up on trying. The application can also be **installed (PWA)** and works **offline**.

**Privacy.** Everything runs **locally**, with no server: your project data never leaves your computer — see [Is my data sent over the internet?](#is-my-data-sent-over-the-internet).

### I would like to improve how the signalised intersections in my area work, but the subject is completely new to me. Will this application help me solve my problem?

This application is a **design facilitator**, not a turnkey toolbox. It makes visible how safety constraints, regulations and the phasing of a signalised intersection interact, but it assumes some familiarity with the subject (cycles, intergreens, road user types, conflicts).

If these notions are unfamiliar, the most practical route is through your engineering consultancy or your traffic engineer: invite them to use the tool. They can design your signal plans and hand you readable diagrams (exportable to PDF) — clear material for your committees, your investment decisions or your discussions with an operator.

Either way, the application shows what happens "under the bonnet" of a signalised intersection and makes it easier to understand the timing choices with your technical counterpart.

### How can I get the most out of working with my partners around the tool?

The main lever is **interoperability**. Encourage all your partners — engineering consultancy, operator, equipment supplier, technical departments of other local authorities — to adopt the application. You will then share a **single exchange format** (`.json`) and a **common visual language** (the diagram), independent of everyone's proprietary tools.

In practice, this interoperability lets you:

- **exchange `.json` projects** rather than frozen deliverables — each partner opens, edits or comments on them from their own computer, without depending on any particular software suite;
- **iterate quickly** on phasing or cycle variants, checking live that there are no conflicts;
- **prepare decisions** ahead of technical committees: diagrams become decision-making material rather than interim deliverables;
- **ensure continuity** of information between stakeholders and throughout the life of the project (design, approval, operation, updates).

As the application is free and open source, there is no financial or contractual barrier to your partners adopting it.

### I already use another tool that does not fully satisfy me, but I do not want to re-enter all my signal plans. How can I migrate my existing data?

**If your tool is DiagFeux, there is a way, but it is not finished yet:** TraCflux offers an import of **`.dfe`** projects, still at draft stage. It has never been tested on a real file: the imported plan is a starting point to be checked, not a faithful conversion. Details, and how to help move this forward: [Can I recover my old DiagFeux studies?](#can-i-recover-my-old-diagfeux-studies).

For other tools, native import is currently limited (partial Excel, HTM, and JSON for the application's own format). **Interoperability** with other signal controller programming systems — proprietary or open — is a major line of development for the tool.

Because the application is **free and open source**, adding a parser for a given format is entirely feasible:

- **Report the need:** open a [GitHub issue](https://github.com/ThierryClm/TraCflux/issues) stating the source tool, the output format and a sample file (anonymised if necessary). The more widely the need is shared, the more the development effort can be prioritised.
- **Contribute, or have someone contribute:** a third-party developer can propose a parser through a *pull request*. The native `.json` format serves as the target structure.

**In practice, until a parser exists:** the pragmatic approach is to start with **one or two pilot intersections** that you re-enter in full. This lets you confirm what the tool brings to your work before committing to a wider migration. Once the added value is confirmed, you can either request a parser (GitHub issue with a sample of your format) or organise a gradual re-entry of your intersections.

### Can I recover my old DiagFeux studies?

**Probably — but the feature is not finished yet, and we cannot guarantee anything today.**

The entry exists: **File → Import → DiagFeux project (.dfe)**. It is marked *(draft)* in the menu, and the application warns you before converting. That is not a stylistic precaution.

**What is in place.** The importer is written, and it reads the format: it was built from the **official XML schema** published with the DiagFeux source code, and from the software's documentation. The conversion logic — phasing to independent signal groups, rebuilding the intergreen matrix — is in place and covered by tests.

**What is missing, and it is the main thing.** This importer **has never met a real `.dfe` file**. It was developed against a specification, not against data. Yet a specification describes what is allowed, not what files actually contain: successive versions of the software, fields left empty, conventions specific to each consultancy. Until that test has taken place, the result must be treated as a **starting point to be checked**, not as a faithful conversion.

**You can unlock this step.** If you have a DiagFeux project, even anonymised, that you can share, [open an issue](https://github.com/ThierryClm/TraCflux/issues): a real file will make it possible to check the conversion beyond the fictitious test sets.

**What the importer can read**, according to the schema:

- the **signal groups** (signal lines), with the type deduced from the signal (vehicles, pedestrians, buses, trams, cyclists);
- their **offsets** and **green times**, deduced from the phase sequence (and from the start / end offsets);
- the **intergreen matrix** — rebuilt according to the DiagFeux rule: *clearance red + amber time*;
- the **operating plans** and their **cycle**, up to 15 tabs; a scenario without an operating plan is brought in as a base plan, labelled as such;
- the intersection **properties**: municipality, identifier, controller (manufacturer and type), inside or outside a built-up area, study author, dates and comments.

DiagFeux **phasing** is converted to the TraCflux model, where **each signal group remains independent**. The operating plans provide the actual durations; their base plan provides the minimums and constraints. A line can stay green over two consecutive phases, including across the end of the cycle. Disjoint green periods, or presence in every phase, are rejected when they cannot be converted faithfully. The offsets and clearance times in the file are kept: any conflicts remain to be checked in TraCflux.

**What is not brought in:** the **geometry** (arms, lanes, islands, pedestrian crossings, DXF background). TraCflux does not use a geometric model: it relies on a **background image** (aerial photo, CAD drawing or sketch) on which you position the signal group arrows. Origin–destination **traffic matrices** are aggregated when the movements allow a certain assignment. A movement shared between several signal groups is not counted twice. Volumes without a certain assignment, particularly in spreadsheet mode, are kept in the project comments. Since minimum greens are shared between plans in TraCflux, the maximum is used when they differ between scenarios; the source values appear in the plan remarks.

On import, TraCflux lists the points to check and the data that was not brought in.

**The three goals for finishing the feature**, in order of importance:

1. **Validation on real files** — the only one that conditions the others, and which depends solely on someone making a `.dfe` available.
2. **Ambiguous traffic assignments**, which still require manual rework from the preserved matrices.
3. **Export to DiagFeux**, in the other direction, which has not been started. The import aims to extend the use of existing studies, not to maintain a round trip between two tools, one of which is no longer maintained.

### What is DiagFeux, and why does TraCflux import it?

**DiagFeux** is the signal timing diagram design software developed by **CERTU** (Centre d'études sur les réseaux, les transports et l'urbanisme, the former French centre for networks, transport and urban planning), now part of **Cerema**. Active in the 2000s, it was based on the method of CERTU's *Guide des carrefours à feux* — the French methodological reference for signalised intersections.

It is **no longer maintained**. Originally commercial, its code was published under the **GPL** licence on [GitHub](https://github.com/CEREMA/territoires-ville.DiagFeux) in 2019, for archival purposes. Cerema no longer distributes the installers.

Yet many engineering consultancies and local authorities **still hold studies produced with DiagFeux**. The aim of the import is simple: **extend the usefulness of this legacy** rather than condemn it to re-entry. In that sense, TraCflux is meant as a **natural successor to DiagFeux** — the same calculation method (saturation flow of 1,800 pcu/h per lane, Webster's method), but a finer signal-group-based model and new capabilities (micro-regulation, green wave, capacity diagnosis, multi-screen presentation).

The importer was written **from the public format** (XML schema in the open repository) and the software's documentation — no DiagFeux code was reused.

### Can I import my intersections from an Excel file?

**Not directly, in most cases.** The Excel import built into TraCflux is designed for **one specific file structure** — the one the author has historically used for his own projects. It cannot be used as is on Excel files from other practices, since every organisation has its own conventions for sheets, columns and naming.

A **custom import is still possible**, provided a **specific development** is carried out based on exact knowledge of the source file's structure. This becomes relevant when **migrating a whole set of intersections** to TraCflux, when the number of projects to bring over makes manual re-entry unrealistic.

If you are in that situation, the recommended channel is the project's GitHub repository: open an [issue](https://github.com/ThierryClm/TraCflux/issues) describing the need (number of projects concerned, an anonymised sample file, the layout of your sheets) so that an *open source* development can be discussed or contributed. TraCflux's native `.json` format serves as the target structure — the only value a parser adds is reading your source Excel format correctly.

### Is the Excel import safe?

**Only import `.xlsx` files from a known source** (your own sheets, or those of identified colleagues). The library used to read Excel files (`xlsx` / SheetJS) has two known vulnerabilities — *prototype pollution* and *regular expression denial of service* — with no fix published on the official npm registry. A malicious `.xlsx` file opened through the import could disrupt the browser tab.

In normal use of TraCflux (a local, single-user tool, with files you produce yourself), the risk is low: an attacker would have to send you a specifically crafted file (phishing). There is no risk to the operating system or to your other saved projects. The situation is documented and accepted as is while use remains local — see the [README](README.en.md#security-and-known-limitations) for details.

**About macros:** TraCflux reads an Excel file through a **JavaScript library, in the browser** — it only retrieves **cell values** and **runs no macros (VBA)**. The classic risk of Office documents (a malicious macro that runs when the file is opened in desktop Excel) therefore **does not exist** in TraCflux. Note, however, that the caution above is **not** about macros but about **where the file comes from** — a file without macros can also be deliberately malformed to exploit the reading library. Accepted formats: `.xls` and `.xlsx`.

### Who is this tool for?

For **traffic engineers, engineering consultancies and local authority technicians** who design or analyse traffic signal plans. It is also useful for students in urban engineering or road operations learning to size signal timing diagrams.

### Is the application suited to my level of expertise?

It is aimed at two profiles, who get different benefits from it:

- **Experienced signal control practitioner** — the application acts as a **checking and analysis aid**: automatic conflict detection, visual differences in the matrices between signal plans, and the identification of overlaps and asymmetries spare you errors that no eye can keep track of over dozens of intersections. You keep control of the design choices; the application makes sure they are consistent.

- **Less experienced profile or occasional use** — the application acts as **guided support**: the matrix and fields are documented with tooltips, the diagram makes sequences visible, and an example project lets you explore a real case before entering your own. You learn as you build, without needing to master all the terminology from the start.

In both cases, the added value is the same: **making visible what mental reasoning can no longer hold at scale** — conflicts, differences between signal plans, broken symmetries. That is precisely where errors most often hide.

### What modules does the application consist of?

The application is a **solution organised into two complementary modules**:

- **Signal Timing Diagram** *(main module)* — the default window at launch. This is where you design and analyse an intersection's signal plans: signal groups, intergreen matrix, timing diagram, micro-regulation, multiple plans, simulation, etc. This module works **on its own**.
- **Green wave** *(complementary module)* — a dedicated window, opened from the **Green wave** menu of the main module. It coordinates several intersections along a road corridor (time-space view, bandwidths, outbound/inbound green waves). This module **necessarily relies** on intersection projects previously created and saved in the main module — it cannot be used alone.

Both modules share the same data (local storage, themes, settings) and the same portable `.json` format. You can open several windows side by side to compare or switch between projects.

### What can you do with it?

Define signal groups (VL general traffic, TC public transport, cyclist, pedestrian), build the intergreen matrix, view the timing diagram of each signal plan, detect conflicts automatically, simulate actions (skipping, early start, rest point…), manage several signal plans per intersection, calculate a green wave, and export to PDF/PNG/Excel.

### What classic pitfalls does the application help you avoid?

A few situations that the application **detects or makes visible immediately**, and which often go unnoticed when reading or calculating by hand:

- **Insufficient intergreen hidden by an offset** — a clearance time required in the matrix ends up shorter in the diagram because of an offset adjusted elsewhere. The cell turns red; the tooltip on hover gives the actual value versus the required value.
- **Undetected asymmetric matrix** — a value entered for GF*x* → GF*y* with no counterpart GF*y* → GF*x* (or vice versa). The missing cell is highlighted in orange, and the list of asymmetric pairs is shown below the matrix.
- **Unintended difference between a signal plan and the reference plan** — when switching from PF1 to another plan, a matrix value changed by mistake shows up at once (red or green text depending on the direction of the change, with a tooltip stating "Increased / Reduced by X s vs base PF").
- **Overlapping greens** between two conflicting signal groups — impossible to spot at a glance on a dense diagram; the application finds it and describes it ("Conflict: the greens of GF*x* and GF*y* overlap").
- **Second window conflict** with another signal group's main green — the list appears automatically below the matrix.

These checks do not replace the designer's judgement — they free up thinking time by removing mechanical errors, so you can focus on the choices that deserve reflection.

### What are its current limitations?

The application is designed for **designing and optimising** signal plans, not for running real installations. It does not do microscopic traffic simulation (such as AIMSUN or VISSIM), does not connect to controllers in the field, and only handles simple coordination (green wave) — not a full multi-intersection network.

Its [diagram design assistant](#can-tracflux-help-me-build-a-signal-timing-diagram) produces a first draft of a signal plan from the traffic flows — cycle, greens, signal group placement; the input data and phasing choices remain the user's ([see its limits](#what-are-the-limits-of-the-diagram-design-assistant)).

### Do you offer support for complex intersections?

A support service is **being considered for a later stage** of the project, but **is not yet operational**. The idea: to offer help with designing the timing diagram of complex intersections, making the most of the tool's combined phase-based and signal-group-based control. Two forms of service are envisaged — **à la carte technical assistance** or **full handling of the project** from data supplied by the user — with terms and contact details to be specified once the service is available. See the [Services & support](README.en.md#services--support) section of the README.

### What features might come in the future?

Several options appear greyed out in the File menu — they correspond to lines of development that are not yet operational:

- **Interoperability** — exchanging signal controller programming data with other systems on the market, proprietary or open. This is an important opening for the tool: bringing in and handing back signal plans without re-entry, fitting into traffic engineers' existing ecosystem. The potential is significant and it is a preferred direction of development.
- **Excel import** depends on the Excel file template (layouts vary from one vendor to another, sheet structures differ between agencies) — not generalised in this version. Excel export remains operational.

These features will be worked on if the need is confirmed by several users.

### Is it really free?

Yes, completely. The code is published under the free [GNU AGPL v3](LICENSE) licence — you can use, modify and redistribute it at no cost and with no restriction on personal or professional use.

---

## Data and privacy

### Is my data sent over the internet?

**No, never.** The application runs entirely in your browser, with no server. No project data leaves your computer — not even an error log (the diagnostic report is downloaded locally, never sent).

### Can I use it without an internet connection?

Yes. Once the page has loaded, the application works without a connection. You can download it locally (zip provided in the Releases) and use it offline indefinitely.

### Where are my projects stored?

Active projects are kept in the browser's **localStorage** (≈ 5 MB available); *File → Restore a recent project* lists them, and its **i** button reminds you that these are the latest versions saved automatically **on this computer**. For lasting storage, save the project as `.json` with **File → Save** — in Chrome and Edge, the file goes to your disk or to a network share of your choice; in Firefox, Safari and Brave, it is downloaded (see [Which browsers and systems are supported?](#which-browsers-and-systems-are-supported)).

### How do I share a project with a colleague?

Export the project as `.json` and send the file (email, network share, USB stick). Your colleague opens the application and loads the file with **File → Open project**. No account or remote service is needed.

---

## Practical use

### I am new to the subject and the number of parameters to enter is daunting — how can I get guidance while entering data?

Every field of the form, the matrix and the micro-regulation conditions table is documented by a **tooltip** that appears on hover and explains what it expects (meaning, format, typical order of magnitude). This lets you get familiar with the tool gradually, without having to remember everything at once.

Once you are comfortable with part of the interface, you can **turn tooltips off section by section** (Main page, Configuration, Diagram, Matrix, Traffic, Micro-regulation conditions) from the **Layout → Tooltips...** menu: the interface becomes cleaner as your mastery grows. This preference is saved at application level.

In addition, the welcome screen offers **"Explore with an example project"**: an intersection already filled in, freely editable but not saveable — ideal for understanding concretely what the various fields are for, without any risk of damaging your own work.

### How can I explore the application without entering a project from scratch?

Two anonymised example projects are provided. At launch, on the welcome screen, click **"Explore with an example project"** (Diagram module) or **"Explore with an example green wave"** (Green wave module): the example opens in a **new window**, without touching any work in progress. It is freely editable for exploration, but **cannot be saved** — to start your own project, use **File → New project**.

You can also download the files directly and open them with **File → Open**: [Carrefour_Exemple.json](public/Carrefour_Exemple.json) (intersection) and [Onde verte_Exemple.json](public/Onde%20verte_Exemple.json) (green wave).

### Where should I start on a new intersection?

Follow the order of the interface: describe the signal groups (*Configuration* tab), fill in the intergreen matrix, build a first reference signal plan — the [diagram design assistant](#can-tracflux-help-me-build-a-signal-timing-diagram) can draft it from the traffic flows —, resolve the reported conflicts, then derive the other plans and refine the micro-regulation. The **example project** on the welcome screen shows a fully filled-in intersection.

The step-by-step approach is described in the online help (**Help** menu, section *Recommended approach for a new intersection*).

### Can TraCflux help me build a signal timing diagram?

Yes: that is the job of the **diagram design assistant** (**Diagram → Design assistant…** menu). From the traffic flows, it proposes the critical path, a cycle time (Webster's method), the split of greens and the placement of signal groups, as well as initial micro-regulation conditions: vertical actuations, early cut-offs, bus rest points. Each proposal is justified and can be undone with Ctrl+Z.

It drafts the signal plan in a few minutes, so that you refine a consistent base rather than start from a blank page. How it works in detail is described in the online help (section *Design assistant*).

### What are the limits of the diagram design assistant?

It is a **starting point**, not a turnkey design. The input data (traffic flows, minimum greens, intergreens), the phasing, the writing of micro-regulation conditions and knowledge of the site remain the designer's. Webster's cycle minimises average vehicle delay, but on its own does not account for pedestrian waiting time, coordination or public transport priority.

Designing a signal timing diagram remains a discipline for **traffic engineers or experts**: the assistant serves that expertise without replacing it. Details are in the online help (section *Design assistant*, "What the assistant leaves to the designer").

### Can an AI agent help me?

Yes. The **Diagram → AI review** menu opens the *AI expert* window, which prepares the request handed to a Molted agent: type of study (design or optimise the active signal plan), project elements provided, then a free prompt that ready-made suggestions can complete. The entry stays active with no project open, to design a new intersection from its coordinates or from imported data (CSV, DiagFeux).

The agent prepares and checks the work; the designer stays in charge and validates. What the agent brings and its limits are set out on the [Molted.studio page dedicated to TraCflux](https://molted.studio/dreams/ai-agent-for-traffic-signal-design), also reachable through **About → Molted.studio**, and in the online help (sections *AI review* and *With an AI agent*). Files handed to an agent leave your computer: check that you are allowed to share them.

### Which browsers and systems are supported?

**Chrome, Edge, Firefox, Safari and Brave** in a recent version (2 years old at most). As the application is a web page, it works equally on **Windows, macOS and Linux**, as well as in Citrix or remote desktop environments.

One practical difference concerns files. **Chrome and Edge** open their own *Open* and *Save* dialogs: you choose the folder, and the application remembers the most recently used folders. **Firefox and Safari** do not have these dialogs, and **Brave** disables them to protect privacy: *Open project* uses the standard file picker, and *Save* **downloads** the `.json` file under the project name. It then lands in the downloads folder, unless the browser is set to ask where to save — in Firefox: *Settings → General → Files and Applications → Always ask you where to save files*; in Brave: *Settings → Downloads → Ask where to save each file before downloading*. Saving a second time under the same name may lead the browser to rename the file, for example `Carrefour (1).json`.

Installing as an application (*Install* button in the address bar) is offered by Chrome, Edge and Brave.

**Brave** works like Chrome, whose engine it shares, apart from the file handling. Its *Shields* have nothing to block: TraCflux loads no advertising and no trackers.

### Can I use it on a smartphone or tablet?

**Yes, and without installing anything**: just open [tracflux.com](https://tracflux.com/?lang=en) in the device's browser. The application adapts — on a narrow screen, or a short one such as a phone held in landscape, the parameters panel no longer sits beside the diagram but moves **above** it. Everything is then reached by scrolling vertically; the diagram, wider than the screen, unrolls by **scrolling the page sideways**, name column included, and can be seen in full by zooming out. The micro-regulation conditions table scrolls the same way.

**Tested in the field.** Viewing a project on a phone works: horizontal and vertical scrolling respond, signal plans can be browsed, tables are readable.

**What it is for.** Checking a signal plan in the field, at the foot of the intersection, verifying an offset or a green time. Showing a phasing to someone without getting out a computer. Reopening a project received by email to look through it before a meeting.

**What you should know.** The screen is still small, and the application was designed for a workstation: data entry is **more laborious** than with a keyboard and mouse, and comfort decreases with the number of signal groups. Designing a 32-group intersection on a phone is possible, but hardly sensible. Detached windows, finally, serve no purpose on a device that shows only one window at a time.

**The best compromise is a tablet**, in landscape orientation: the width is often enough to keep the two-column workstation layout.

As on a computer, the application can be **installed** from the browser (browser menu → *Add to Home Screen*): it then opens like an app and works offline.

### How does the application update?

No reinstalling and no cache to clear: the application is a **PWA** (Progressive Web App). A new version is downloaded in the background while you work, then a **"New version available"** banner offers to reload. Nothing reloads without your consent: click **Reload** when you are ready — to be safe, after saving your project — or close the banner for later.

### Can I use the application for a presentation to an audience?

Yes, the application is designed to fit this context. Detach the **Intersection image** window from the **Layout → Detached windows** menu. In a video call, that is the only window you share; in person, drag it onto a second screen.

During simulation, this pop-up is animated in sync with your working window: the arrows change colour (green / amber / red) second by second, following the cycle of the current signal plan and the effect of the micro-regulation actions you activate on demand.

**The result for the audience**: a clean, readable visual focused on what matters — the intersection "living" to the rhythm of the cycle.

**For you, the presenter**: you keep full control on your working screen (diagram, matrix, simulation panel, action table), which lets you comment live on the micro-regulation actions you activate (skipping, early start, second window, etc.) and immediately see their effect on the intersection's dynamics shown on screen.

It is particularly well suited to technical committees, internal training, client sign-offs and explanatory sessions with elected officials.

### How do I adapt the display to my screen (laptop, multiple screens)?

Through the **Layout** menu. On a small screen, hide the parameters panel and the secondary columns, and adjust the diagram zoom. On a multi-screen workstation, detach the matrix, the form, the intersection image or the micro-regulation conditions onto a second screen: these windows stay linked to the diagram, and each project gets its detached windows back when it is opened.

Each option is described in detail in the online help (section *Interface layout and screen optimisation*).

### When I reopen a project, not all my detached windows come back. Why?

Because your browser only allows **one window per action on your part**. This is a universal protection against sites that open windows in bursts, and it does not distinguish good ones from bad ones: when you open a project that remembers five, the first one opens and the other four are refused.

TraCflux tells you with a message, but only once per session — it is easy to miss.

**Permission is given once and for all**, and for one site only:

1. Click the icon to the left of the address in the browser bar — a padlock or a slider, depending on the version
2. Find the **"Pop-ups and redirects"** line and set it to *Allow*
3. Reload the page

The remembered windows will then all reopen together. In Chrome and Edge, a crossed-out window icon also appears at the right of the address bar when the blocking happens: it directly offers "Always allow pop-ups and redirects from this site".

One thing to know until you have done this: when a window is refused, the application considers it not detached. If you save straight afterwards, that truncated layout is what gets saved. Give the permission before you arrange your workspace.

### Which import/export formats are supported?

| Format | Import | Export |
|---|---|---|
| JSON (native format) | ✓ | ✓ |
| **DiagFeux `.dfe`** (CERTU/Cerema) | draft, to be checked | (planned) |
| Excel `.xlsx` | (possible depending on template) | ✓ |
| CSV | ✓ | — |
| HTM | ✓ | — |
| PDF (printed report) | — | ✓ |
| PNG (diagram capture) | — | ✓ |

The DiagFeux import brings in the logical signal plan, not the geometry — see [Can I recover my old DiagFeux studies?](#can-i-recover-my-old-diagfeux-studies).

### Which image formats can I use as a background plan?

The intersection background plan ("Intersection image") accepts all common image formats your browser can display:

- **JPEG** (`.jpg`, `.jpeg`) — suited to **aerial photos** from Géoportail, Google Maps, the land registry, IGN, drones or screenshots from GIS/CAD software.
- **PNG** (`.png`) — suited to **line drawings** and **sketches** with clean flat colours, on a white or transparent background.
- **SVG** (`.svg`) — vector, ideal for **drawings exported from AutoCAD, Illustrator** or any tool producing vector output. Stays sharp at any zoom level.
- **WebP, GIF, BMP, AVIF** — also accepted.

The specialised **TIFF / GeoTIFF** (`.tif`) and **HEIC** (iPhone photos) formats, and proprietary GIS formats, are not supported directly (browsers do not display them natively). Convert them to JPEG or PNG with your image viewer, your GIS or an online tool.

The loaded image is **embedded in base64 in the project's `.json` file**: it travels with the project. To keep its size down, the application **optimises it automatically on import** (resizing + WebP re-encoding), without degrading the readability of the background — a message confirms the saving achieved. **SVG** (vector) images are kept as they are. Optimisation happens only once, on import (no recompression when reopening). The source image on your disk is never modified.

### Does TraCflux handle multiple signal plans?

Yes. Each intersection can carry several signal plans (PF tabs), and **each signal plan is a complete, independent programme**: cycle, green times, offsets, intergreen matrix and micro-regulation are its own. You can thus set up an intersection's usual programmes within a single project — morning peak (HPM), evening peak (HPS), off-peak (HC), night (HN), bus priority variant, special events…

**PF1 serves as the reference plan**: on the other plans, any difference in the intergreen matrix is coloured (red = increased, green = reduced) and explained on hover, which makes the differences from one programme to another immediately visible.

Note: TraCflux **designs and analyses** multiple signal plans; the **actual switching** between programmes (time-of-day schedule, traffic-responsive selection) is still handled by the **controller in the field**.

### Is there a limit to the number of signal groups or signal plans?

No strict limit. The application has been tested with around thirty signal groups and several signal plans per project. Performance remains smooth; for very complex intersections, keep an eye on localStorage usage (a warning appears in the diagnostic report above 4 MB).

### What is simulation mode for?

To **test the effect of micro-regulation actions** (skipping, early start, rest point, vertical actuation…) **without modifying the project**. You tick the actions you want: the diagram is redrawn with the simulated cycle, and the resulting conflicts and capacity. Unticking returns instantly to the initial state.

Actions can be combined, and an option lets you compensate contractions at the BTS sync point to preserve coordination between intersections. Details are in the online help (section *Simulation*).

### Can I build and justify a micro-regulation scenario?

Yes. A **scenario** is a combination of actions ticked in the Simulation tab, saved under a name with the signal plan ("bus priority only", "bus priority + early start"…). A plan can carry several, to compare the variants.

The printed report turns it into a **deliverable**: a comparison table per plan (simulated cycle, conflicts, critical movement, degree of saturation, spare capacity), followed by the recalculated diagram of each scenario. Enough to show a client what was kept, what was ruled out and what difference it makes. The step-by-step approach is in the online help (section *Simulation*, "Building and justifying a scenario").

---

## Accessibility

### Can I use the application if I have a disability?

It depends on the need, and here is a frank answer rather than a statement of intent.

**What works well.** Enlarging the display: because TraCflux is a web application, browser zoom enlarges the whole interface, text and fields included. Colour sensitivity and eye strain: seven themes are available, including a colour-blind mode, a high-contrast mode and two warm palettes. Keyboard navigation is visible: the active element always has a clear outline.

**What works partially.** Keyboard control: the main commands have shortcuts, but the diagram itself is handled with the mouse.

**What does not work.** Screen readers are not supported, and animations cannot be turned off. Details are given below.

### I need to enlarge the display — what can I do?

Four levers, from the most general to the most targeted.

- **Browser zoom** — `Ctrl + mouse wheel`, or `Ctrl +` and `Ctrl -`. It enlarges the whole interface: diagram, tables, forms, menus. It is the most effective lever, and it comes from the browser, not the application. In a detached window, it applies independently of the main window.
- **Diagram stretching** (**Layout** menu) — not to be confused with the previous one: it stretches the time scale to space out the phases, without changing the text size.
- **Detaching** (**Layout → Detached windows** menu) — send the matrix, the traffic table or the intersection image to a separate window, which you can maximise or place on a second screen.
- **Hiding** — comments, remarks, signal group names, the configuration panel and tooltips can each be turned off. Fewer elements on screen, more room for what matters.

See also *How do I adapt the display to my screen*, in the previous section.

### I find the colours hard to tell apart

The application offers **seven themes**, in the **Layout → Contrast options** menu:

| Theme | What it aims for |
|---|---|
| **White on black** (default) | Light text on a dark background |
| **Black on white** | Dark text on a white background |
| **High contrast** | Maximum readability: bright colours on a deep blue background, bright yellow focus outlines |
| **Amber contrast** | Amber on charcoal, warm and restful |
| **Colour-blind** | Palette built on the blue / orange axis, with no red–green opposition |
| **Sepia** | Warm tones, designed for long sessions |
| **Midnight blue** | Solarized palette, deep blue-green |

The theme is remembered and also applies to detached windows.

**A limitation to be aware of if you are colour-blind.** The theme adapts the interface — panels, buttons, conflict highlighting. But some colour codes belong to the subject itself and stay on the red / green axis: the signal states in the diagram, and the degree of saturation in the capacity table. For traffic signals, red and green *are* the subject, not decoration. In both cases, the information is still available in another way — spelled out in the tables, and by position in the diagram.

### Can I work with the keyboard?

Partly.

**What works.** The active keyboard element is always shown by a visible 2-pixel outline, adapted to the theme — turquoise in dark mode, blue in light mode, bright yellow in high contrast and amber. `Tab` navigation goes through fields, buttons and menus. Common commands have shortcuts: `Ctrl+Z` and `Ctrl+Y` to undo and redo, `Ctrl+N`, `Ctrl+O` and `Ctrl+S` for projects, `Alt+A` and `Alt+E` to place a switch or a skip on a signal group, and the arrow keys to move an arrow on the intersection image.

**What does not work.** Adjusting the diagram — moving the start or end of a green — is done by mouse drag-and-drop, with no keyboard equivalent. Values can still be edited with the keyboard in the parameters table, which offers a workaround, though a slower one.

### Does the application work with a screen reader?

No, and it is better to say so clearly than to raise false hopes.

The application was neither designed nor tested for screen readers, and its accessibility markup is insufficient for real use. There is also a fundamental difficulty: the core of the tool is a timing diagram, spatial information whose spoken rendering would require a dedicated design, not simply adding labels.

In the same vein, the simulation mode animations cannot be turned off: the system preference for reduced motion is not taken into account.

Both points are identified gaps, not choices. If you are affected and would like to discuss it, feedback is welcome (see *How do I report a bug or request a feature?*).

---

## Accounts and security

### Do I need to create an account to use the application?

No, it is optional. By default, the application opens without a login. The built-in account system (3 levels: read-only, partial, full) is only there to organise how several users share one computer.

### How do I really protect my project files?

The built-in accounts are a **working convention**, not cryptographic protection (see [SECURITY.md](SECURITY.md)). For real protection, use **operating system permissions**: Windows / NTFS ACLs, Active Directory accounts, permissions on network shares or file servers. That level decides who can read, write or delete the `.json` files.

---

## Licence and terms of use

### Why the AGPL v3 licence?

To ensure that **any improvement made to the code remains available to everyone**. If someone forks or hosts a modified version, they must publish their source code under the same licence. This protects the traffic engineering community's ecosystem from being fenced off privately.

### Can I use it in my local authority or my company?

Yes, without conditions. The AGPL v3 licence allows any internal use, public or private, free or paid. You can install the application on as many computers as needed, with nothing to declare.

### Can I modify the code for my own needs?

Yes. You can adapt the code to your internal needs without publishing anything. The only AGPL requirement is that **if you distribute your modified version** (to third parties, or by hosting it as SaaS for external users), you must publish the source code of that version under AGPL v3 as well.

### Can I charge for consulting based on this tool?

Yes, without any restriction. The AGPL licence covers the **software**, not the **services** you build around it: training, configuration, intersection audits, migration support… remain free for you to offer and charge for as you see fit.

---

## Bugs and contributions

### How do I report a bug or request a feature?

Open a [GitHub issue](https://github.com/ThierryClm/TraCflux/issues). For a bug, attach the **diagnostic report** (**About → Diagnostic report** menu), which contains the necessary technical context — no data is sent over the network: you copy or download it yourself.

### How do I contribute to the code?

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: fork the repo, create a branch, write code, add tests, open a pull request. All contributions are accepted under the project's AGPL v3 licence.
