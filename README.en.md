<p align="center">
  <img src="docs/logo.svg" alt="TraCflux logo" width="140" height="140">
</p>

# TraCflux

🇫🇷 [Français](README.md) · 🇬🇧 English

Open-source software for designing and optimising traffic signal plans, for traffic engineers, students, engineering consultancies and local authorities.

TraCflux is a French project: French is its original language, and the interface is also available in English. The **FR / EN** button at the right of the menu bar switches language; on first visit, the interface follows your browser's language.

**Applicable regulations:** TraCflux applies the French regulations for signalised intersections, the *Instruction interministérielle sur la signalisation routière* (IISR, the French interministerial instruction on road signs), Book I, Part 6. Its checks and default values follow from it. Rules differ in other countries, sometimes on essential points: check the regulations in force where you work, and have every signal plan approved by the competent authority.

### Signal Timing Diagram module

![Overview of the application: intergreen matrix on the left, timing diagram of a 13-group intersection in the centre, micro-regulation conditions at the bottom](docs/screenshots/diagramme-principal.png)

### Green Wave module

![Overview of the Green Wave module: time-space diagram of 5 coordinated intersections along a corridor, with outbound and inbound bandwidths and the table of input data](docs/screenshots/Onde-verte.png)

TraCflux is organised into **two complementary modules**:

- **Signal Timing Diagram** *(main module)*: design and analysis of the signal plans of an intersection: signal groups, intergreen matrix, timing diagram, micro-regulation, multiple signal plans.
- **Green Wave** *(complementary module)*: time-space coordination of several intersections along a road corridor, with bandwidth display. Builds on the intersection projects previously created in the main module.

Designed to be used **locally**, with no server: your project data stays in the browser (localStorage) and on your computer.

## Try TraCflux

**[Open the application in English](https://tracflux.com/?example=carrefour&lang=en)**: a sample intersection opens straight away, with no account to create and nothing to install.

Frequently asked questions: [tracflux.com/faq/en](https://tracflux.com/faq/en/), no GitHub account needed.

One-page overview of the tool: [tracflux.com/presentation/en](https://tracflux.com/presentation/en/).

To keep it at hand: the **"Install app"** button in the address bar (Chrome or Edge) turns it into a desktop shortcut, and the application then works offline.

## Why TraCflux

### A durable tool, with nothing to install

TraCflux runs **in the browser**. This choice is a direct commitment to its **longevity**: no dependency on an operating system version, no system library to maintain, no proprietary component. It works on any computer and any system (Windows, macOS, Linux) and will keep doing so.

Two obstacles disappear at once:

- **Deployment**: nothing to install, so nothing for the IT department to approve: you just open a page. The application is also **installable (PWA)** and works **offline**.
- **Confidentiality**: everything runs **locally, with no server**: project data never leaves the computer.

**Importing existing formats** follows the same principle: a project should be able to **outlive the tool that created it**.

### A model that combines phases and signal groups

Traditional signal plan design tools are generally built on a **phase-based organisation**: the signals of a given phase open and close together. This is simple and easy for road users to read, but it constrains the designer in how signal groups follow one another.

TraCflux is built on a **model that combines phase-based and signal-group-based control**. Phasing remains available, both for reasoning and for acting (phase skipping, bubble phasing diagram), but **each signal group stays independent**: it is not locked into a phase, and keeps its own start and end times.

This combination is what makes it possible to express directly **partial overlaps**, **fine micro-regulation** (skipping, second window, early cut-off…), **coordination along a corridor** and **movement-by-movement capacity diagnosis**, all of which a strictly phase-based model makes awkward or even impossible to describe.

### Bus priority

Public transport is a **core orientation** of TraCflux: the micro-regulation variables and actions specific to bus priority (approach time, maximum bus waiting time, green extension, phase skipping, rest point…) are built into the heart of the tool. The aim is to make a priority strategy **explicit, visual and verifiable** (no black box, offline and interoperable) while leaving the engineering decision to the user. TraCflux does not decide the level of priority granted: it provides the language to express it and the means to read it, while preserving safety constraints and the consistency of the signal plan.

### Diagram design assistant

TraCflux includes an **assistant that roughs out a signal plan in a few minutes**, from traffic flows. **Diagram → New signal plan…** creates a blank plan linked to a traffic dataset; **Diagram → Design assistant…**:

- identifies the **critical path** on the diagram: the phases and, in each one, the critical group (the one with the highest capacity used, which may be a pedestrian crossing);
- calculates the **minimum cycle** and the **Webster cycle** (CERTU's *Guide des carrefours à feux*, the French design guide for signalised intersections), rounded up to the next ten seconds, and shares out green times in proportion to demand;
- **pre-fills** the diagram and, if wanted, the bubble phasing diagram;
- **infers the placement of associated groups**, showing for each one the source of the inference (intergreen matrix, group name, geometry of the arrows on the plan);
- **applies everything in one click**: cycle time first, then associated groups, vertical actuations, early cut-offs and bus rest points, and it can all be undone with Ctrl+Z;
- **proposes one vertical actuation per phase**, ending with the first group of the phase to close (intergreens preserved) and sized to carry each group up to the target degree of saturation (90% by default: a phase only shortens once its demand has been served) without going below minimum greens, in iterative mode (shortening one phase gives capacity back to the others) or cautious mode (each zone stands on its own), and adds it to the micro-regulation conditions (AV1, AV2…);
- **proposes early cut-offs with shifts** for lightly loaded vehicle groups (under 81% of capacity used): roughly two thirds of their available time at the end of green, and, as a group action, the groups that can then start earlier without an intergreen conflict;
- **proposes one rest point per bus group**, at the end of the bus green, at the moment when the most groups are on green, with its exit condition ("Wait ends if TPPh_Ln + DAx > N + TMABx"); the index x stands for the route code, to be replaced.

The assistant opens in a detached window that you can move to another screen: the diagram keeps all the space and remains editable while you consult it. On a three-phase cross intersection with a bus lane, the assistant produces a complete, conflict-free diagram, ready to be refined.

**An assistant that serves expertise.** The user stays in control of the input data (traffic flows, minimum greens, intergreens) and of the design choices: phasing, conditions for shortening vertical actuations and other conditional operations (second window, skipping, bus priority), adaptation to the site. Uncertain inferences are flagged "to check" and left to the user. Designing a signal timing diagram is a **discipline in its own right**, which calls for the approach of a traffic engineer or expert and is what gives the intended performance its full meaning: the assistant takes care of the calculation and the setting-up, so that the designer can focus on what makes a good plan ([see the FAQ](FAQ.en.md#can-tracflux-help-me-build-a-signal-timing-diagram)).

### Reusing DiagFeux studies

> ⚠️ **Feature under development.** The importer is built from DiagFeux's official XML schema and documentation, and tested on test datasets built for this purpose. It **has not yet been tried on a real `.dfe` file**. If you have a DiagFeux project (even anonymised) that you can share, [open an issue](https://github.com/ThierryClm/TraCflux/issues): it will directly speed up development.

**DiagFeux**, the signal timing diagram software from CERTU (now Cerema, the French public agency for transport and planning), **is no longer maintained**. TraCflux can import its projects (`.dfe`): groups and signals, operating plans and cycles, offsets, greens, intergreen matrices, properties, and traffic flows whose assignment to groups is certain.

Engineering consultancies and local authorities with old DiagFeux studies can thus **reuse them rather than re-enter them**: **File → Import → DiagFeux project (.dfe)**.

The calculation method remains that of CERTU's *Guide des carrefours à feux* (saturation flow of 1800 pcu/h per lane, Webster method), common to both tools.

## Presentation mode

The application is designed to adapt to **presenting in front of an audience**: technical committees, in-house training, sign-off meetings with a client, or teaching sessions with elected officials.

In a meeting or a video call, detach the **Intersection image** window: it is the only one you share or put on a second screen. During simulation, the arrows change colour (green / amber / red) second by second, following the cycle and the effect of the activated micro-regulation actions.

The audience sees only the essentials (the intersection "living" to the rhythm of the cycle) while you keep full control on your working screen (diagram, matrix, simulation panel, micro-regulation) and comment live on the actions you activate and their effect on the intersection's behaviour.

Hovering makes the link while you talk. Point at an arrow in the shared window: the group's row lights up in your diagram, along with its row in the form and in the traffic data. Hover over a row of your diagram: the matching arrow lights up in front of the audience, surrounded by a halo. "This group is this arrow" is shown rather than described.

## Main features

### Signal Timing Diagram module

- Definition of signal groups (vehicles, public transport, cyclists, pedestrians) with green/amber/red durations
- Intergreen matrix with automatic conflict detection
- Horizontal timing diagram with playhead
- **Design assistant**: new blank signal plan, critical path, Webster cycle rounded up to the next ten seconds, pre-filled diagram and bubble phasing diagram, placement of associated groups with the source of each inference, all applied in one click ([learn more](#diagram-design-assistant))
- **Multiple signal plans**: signal plans managed in tabs: the same intersection declined into several programmes (morning peak, evening peak, off-peak, night, events…), each with its own cycle, green times, offsets, intergreen matrix and micro-regulation
- Micro-regulation action table per plan (skipping, early start/early cut-off, etc.)
- **Simulation mode**: the ticked actions combine and the diagram is redrawn over the recalculated cycle, without touching the original plan: actions that overlap the end of the cycle are taken into account, skippable green is crossed by a hatched band, and hovering over an action lights up its arrows in the intersection image
- **Micro-regulation scenarios**: several combinations of actions per signal plan, each named and saved with the project. Simulation shows its recalculated cycle, the remaining conflicts and the effect on capacity; the printed report compares them in a table per plan, then details each scenario, with the actions retained and rejected ([see the FAQ](FAQ.en.md#can-i-build-and-justify-a-micro-regulation-scenario))
- Customisable background plan (aerial photo, CAD plan, line drawing) with animated group arrows, automatically optimised on import (resizing + WebP) to keep the project light

### Capacity and diagnosis

- **Spare capacity**: detachable panel: capacity offered (pcu/h), degree of saturation, spare capacity, **average delay (Webster)** and queue, movement by movement
- "Intersection diagnosis" summary: critical movement and overall spare capacity
- **Capacity of signal plans and scenarios**: the day's plans, diagram versions and micro-regulation scenarios side by side, on screen and in the printed report
- Method in line with the *Guide des carrefours à feux* (saturation flow of 1800 pcu/h per lane)

### Interoperability

- **Import of DiagFeux projects (`.dfe`)** *(under development)*: reuse of studies carried out with the CERTU/Cerema software (see [Reusing DiagFeux studies](#reusing-diagfeux-studies))
- Excel / CSV import, JSON export
- PDF and PNG export of the diagram, full printed report, in A4 landscape or portrait; printing happens in a separate tab, without freezing the application

### Green Wave module

- Coordination of several intersections along a road corridor
- Time-space display with bandwidths (outbound and inbound)
- Interactive adjustment of offsets, speeds and signal plans
- One-way synchronisation: data refreshed from the main module's projects into the green wave

### Across the application

- Themes (dark, light, high contrast, amber, colour-blind, sepia, midnight blue)
- **Detachable windows**, to share in a video call or put on a second screen: matrix, form, properties, traffic data, conflicts, spare capacity, micro-regulation conditions and variables, remarks, intersection image, and a **read-only mirror of the diagram**. Detached windows follow the project: they reopen when it is reopened, which requires pop-ups to be allowed for the site, as browsers only open one per user action ([see the FAQ](FAQ.en.md#when-i-reopen-a-project-not-all-my-detached-windows-come-back-why))
- Installable application (PWA), works offline, with a "new version available" banner
- Diagram comments and remarks: **Show**, **Hide** or **Automatic** (only for signal plans that have any), a setting saved with the project
- **Browsers**: Chrome and Edge open and save projects in the folder of your choice; Firefox, Safari and Brave use the standard file picker to open and download the `.json` to save
- **Usable on smartphones and tablets**: on a narrow or short screen, the layout stacks and the page scrolls sideways to show the whole diagram; tried and tested in the field for viewing a plan, with data entry remaining a job for a desktop computer ([see the FAQ](FAQ.en.md#can-i-use-it-on-a-smartphone-or-tablet))
- Diagnostic report for bug reports (local, nothing sent over the network)
- **Interface in French or English**: **FR / EN** button at the right of the menu bar; by default the interface follows the browser's language, and `?lang=en` or `?lang=fr` in the address forces it

## Development

For working on the code. Everyday use requires none of this: see [Try TraCflux](#try-tracflux).

Requirements: [Node.js](https://nodejs.org/) 20.19 or later (22.12 or later on the 22 branch), as required by Vite.

```bash
git clone https://github.com/ThierryClm/TraCflux.git
cd TraCflux
npm install
npm run dev
```

The application opens at `http://localhost:3000`.

Identifiers and comments mix English and French, and the business vocabulary stays in French; the interface text is written in French and translated through `src/i18n/` (terminology: [`src/i18n/GLOSSAIRE.md`](src/i18n/GLOSSAIRE.md)).

## Commands

| Command | Effect |
|---|---|
| `npm run dev` | Development server (hot reload) |
| `npm run build` | Production build into `dist/`; first regenerates the FAQ and this overview (`docs:build`) |
| `npm run preview` | Local preview of the production build, at `http://localhost:4173` |
| `npm run serve` | Rebuilds `dist/`, starts the preview server if it is not running, then **checks that it really serves this build** |
| `npm test` | The tests (Vitest), in watch mode |
| `npm run test:run` | The tests, once |
| `npm run test:coverage` | The tests with coverage measurement; fails below the thresholds set in `vite.config.ts` |
| `npm run test:ui` | The same tests in the Vitest graphical interface |
| `npm run types` | TypeScript type check, of the application and of the user journeys (`e2e/`) |
| `npm run lint` | Code analysis by Oxlint (`.oxlintrc.json`): errors block continuous integration, warnings are debt to reduce |
| `npm run e2e` | Real user journeys (Playwright) on the built version: open and save, sample project, matrix colours, adding a condition, detached window, PNG export, printed report. Browsers: Chromium, Edge, Firefox and WebKit (Safari's engine), plus Brave if installed (or pointed to by `BRAVE_PATH`). First time: `npx playwright install --with-deps chromium msedge firefox webkit`. A single browser: `npm run e2e -- --project=firefox` |
| `npm run docs:build` | Regenerates the FAQ (`public/faq/`, `public/faq/en/`) and the detailed overview (`public/presentation/details.html`, `public/presentation/en/details.html`) from `FAQ.md`, `FAQ.en.md` and the READMEs; run automatically before each build |
| `npm run check` | Dependency health report: vulnerabilities and outdated versions, with those that reach the browser kept apart from those confined to the build toolchain |
| `npm run release` | Bumps the version, updates `src/version.ts` and `package.json`, creates the commit and the tag (see [VERSIONING.md](VERSIONING.md)) |

As the project sometimes goes several weeks without changes, `npm run check` is the command to run when picking it up again: new security advisories may have appeared without a single line of code having changed.

### Continuous integration

On every pull request to `master`, GitHub checks types, lint, tests with their coverage thresholds and the build, then runs the user journeys in the browsers. A merge into `master` publishes the application on [tracflux.com](https://tracflux.com) after running the tests again.

The maintainer's setup (local PWA preview, cache troubleshooting, Windows launchers, branch previews) is described in [DEVELOPPEMENT.md](DEVELOPPEMENT.md) (in French).

## Example

A sample project is provided in the [`examples/`](examples/) folder. Open the application, then use **File → Open project** and select `examples/Carrefour_exemple.json`.

## Architecture

React + TypeScript (strict) + Vite application, with state centralised in [`src/hooks/useTrafficLight.ts`](src/hooks/useTrafficLight.ts), split into sub-modules in [`src/hooks/trafficLight/`](src/hooks/trafficLight/). See [`CLAUDE.md`](CLAUDE.md) for implementation details (data structures, timeline rendering, conflict detection).

## User accounts

The application includes an account system with 3 permission levels (read-only, partial editing, full editing), with passwords hashed with SHA-256.

**It is disabled by default**: on opening, you go straight into the application, with no login screen. It is meant for shared computers and is enabled from **About → Users → Enable accounts**. Once enabled, the application asks for a login every time it opens; it can be disabled in the same place, and the accounts created are kept.

**Important: what this system is, and is not:**

- **What it is**: a working convention for organising the sharing of a computer between several users (for example a shared PC in an office). It prevents accidental changes (a visitor in read-only mode cannot accidentally overwrite a project).
- **What it is not**: cryptographically strong protection. As the application runs 100% in the browser, with no server, anyone with access to the computer can technically bypass the accounts (DevTools, modifying the delivered code, etc.). And since the source code is published under the AGPL v3 licence, the mechanism is publicly visible anyway.

**Real security of project files** must be ensured at the operating system and local network level: NTFS permissions / ACLs on the network share, Windows / Active Directory accounts, folder permissions on the file server. That level decides who can read, write or delete the `.json` files exported by the application.

## Security and known limitations

### Excel import: files from external sources

The library used to read Excel files (`xlsx` / SheetJS, version `0.18.5`) has two known vulnerabilities, with no fix published on the official npm registry:

- **Prototype Pollution** ([GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6)), CVSS 7.8
- **ReDoS** (Regular Expression Denial of Service, [GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9)), CVSS 7.5

Fixed versions exist only on `cdn.sheetjs.com` (SheetJS withdrew its community edition from the npm registry in 2023).

**Recommendation for users:** only import `.xls` / `.xlsx` files from a **known source** (sheets produced by you or by identified colleagues). A malicious file opened through the import could disrupt the browser tab.

**About macros:** files are read by a JavaScript library in the browser, which only extracts **cell values** and **runs no macros (VBA)**. The risk of a macro running on opening (specific to desktop Excel) does not exist here. Vigilance is therefore about the **origin of the file** (potentially malformed content), whether or not it contains macros.

**Risk assessment for the intended use:** low. TraCflux is a **local, single-user** tool; `xlsx` is only called when the user manually selects a file ([`src/utils/excelImporter.js`](src/utils/excelImporter.js)). No risk to the operating system, no risk to other saved projects. The only residual vector: targeted phishing.

**Current decision:** status quo as long as use remains local. A migration to `xlsx-js-style`, `exceljs` or SheetJS's fixed off-npm version will be considered if the app moves towards a multi-user deployment.

## Frequently asked questions

An [FAQ](FAQ.en.md) answers common questions (data confidentiality, import/export formats, licence, sharing projects, etc.).

## With an AI agent

TraCflux is a design tool, and you are the designer. An AI agent, for example a [Molted agent](https://molted.studio/dreams/ai-agent-for-traffic-signal-design), can use it at your request, in a browser, to prepare and check the work.

**What it brings**

- It enters the signal groups, traffic flows and intergreen times you provide into a project.
- It runs the design assistant, conflict detection and diagram analysis, then summarises the results for you.
- It compares the capacity used across several signal plans and scenarios.
- It prepares the printed report.

**Its limits**

- It can make mistakes: misread a count or a drawing, swap two groups, fill in missing data with an assumption.
- It does not know the site: visibility, actual behaviour, the operator's constraints.
- TraCflux checks the plan against the data entered. If an intergreen time is wrong, the absence of conflicts proves nothing.
- Neither the agent nor TraCflux certifies that a plan complies with regulations.
- TraCflux keeps your projects on your computer, but files you hand to an agent leave it. Check that you are allowed to share them.

**You stay in control**

Phasing, minimum greens, intergreen times, priorities and micro-regulation conditions remain your decisions. Ask the agent for the source of each value and the list of its assumptions, then review the project in TraCflux. What it produces remains a draft until a qualified person has checked and approved it.

## Services & support

A support service for designing signal timing diagrams is **being considered for a later stage** of the project. The idea: to offer, for complex intersections, help that makes the most of the tool's combined phase-based and signal-group-based control.

Two forms of service are envisaged, **à la carte technical assistance** or **full handling of the project** from data supplied by the user, but **this offer is not yet operational**.

*(Terms and contact details will be given when the service becomes available.)*

## Release notes

Notable changes are recorded in the [CHANGELOG](CHANGELOG.md) (in French). The project follows [semantic versioning](VERSIONING.md).

## Contributing

Contributions are welcome. For a bug or a suggestion, open a [GitHub issue](https://github.com/ThierryClm/TraCflux/issues). To propose a patch, fork the repository and open a pull request.

A diagnostic report can be generated from the app (**About → Diagnostic report**) and attached to an issue to help with debugging.

## Licence

This project is distributed under the **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later). See the [`LICENSE`](LICENSE) file for the full text.

In short:
- You may use, modify and redistribute the software.
- If you distribute a modified version (including by making it available over a network), you must publish the corresponding source code under the same licence.
- No warranty is provided.

© 2026 Thierry Colmon
