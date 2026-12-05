# Project Memory — Script Beanie (PromptBeast Studio Pro)

> **Rule:** Update this `memory.md` file after every user message and every assistant reply with key decisions, findings, file changes, and next steps.

---

## 1. Current App Overview
- **Name:** Script Beanie (PromptBeast Studio Pro)
- **Workspace:** `d:\AntiGravity\ShortStudio\promptbease with map`
- **Tech Stack:**
  - **GUI:** PySide6 (Qt6) with FrameForge Red & Black aesthetic (`#101010` / `#0D0D0D` canvas, `#E53935` / `#FF4B4B` red accents, clean neutral panels, no unwanted borders).
  - **LLM Engines:** Hybrid Gemini + Groq multi-key pooling (`app/ai/gemini_engine.py`, `app/ai/groq_engine.py`).
    - Stage 1 (Bibles) & Stage 2 (Storyboards, up to 40 scenes/batch) -> Gemini Multi-Key Pool (`gemini-3.5-flash-lite` default with failover).
    - Stage 3 (Prompt Expansion, 180–220 words/prompt + Second-Pass QC) -> Groq Multi-Key Pool (`groq api.txt`).
  - **Audio & Alignment:** `faster-whisper`, `app/core/narration_workflow.py` (O(N) monotonic phonetic anchor aligner), `speech.json` word-level timestamps.
  - **Video Rendering:** Native FFmpeg (`app/core/video_renderer.py`), Ken Burns motion on still images, random transitions (`TransitionStyle`: `RANDOM`, `DIP_TO_BLACK`, `CROSSFADE`, `CUT`), dynamic spoken-word karaoke zoom ASS subtitles (`150%` scale via `app/core/subtitle_engine.py`).
  - **Backend / Scripts:** `backend/` (FastAPI server/inference/pipeline), `scripts/`, `tests/`.
- **4-Stage Production Pipeline:**
  1. **Production (Setup):** Single-folder asset ingestion (`.txt` script, `speech.json`, audio `.mp3`/`.wav`/`.m4a`, skipping `.srt`), visual style selector (`config/visual_styles/*.json`, 11 styles including `zombie_survival`, `whatif_flat_vector`, `century_old_photograph`, `3d_red_blue_stickman`, etc.), Generate Bibles & Storyboard.
  2. **Studio:** Prompt Grid review/approval, Re-Plan, Groq AI prompt expansion (180–220w), Second-Pass QC.
  3. **Images:** Gemini Multi-Account Hub / image binding (`AssetManager.auto_bind_images_to_scenes` with clean `001.png`..`N.png` sorting), single bulk prompt export (`01 `, `02 `, ...).
  4. **Deliverables:** FFmpeg MP4 video compilation with Ken Burns + transitions + karaoke subtitles.
- **Map / Modality Hook Already in Models:**
  - `VisualScene.visual_modality` in `app/models/scene.py` already lists `tactical_map` alongside `cinematic_scene`, `infographic_chart`, `blueprint_schematic`, `historical_document`, `data_counter`.
  - Currently, the app generates **still images and prompts for every scene** and applies Ken Burns pan/zoom in FFmpeg.

---

## 2. Preserved Context from Previous Chat History (Consolidated)
- **Sub-Clause Scene Alignment & Re-Plan:** Scenes follow natural clause/sentence boundaries; auto-heals dummy 3.5s placeholders on `speech.json` import; Groq multi-key pools persisted in `config/user_settings.json` and `groq api.txt`.
- **Century-Old Photograph Archival Treatments:** Integrated woodblock/engraving plate split, accordion/leporello, silver mirroring, fold creases, diptych split, antique map overlay, etc.
- **UI & Workflow Constraints (User Directives):**
  - Single unified Next button across every pipeline step.
  - Do NOT auto-load placeholder `speech.wav` or `speech.json` on startup.
  - Thumbnails feature and separate Scene Sync tab were intentionally removed.
  - Master AI Prompts must include: `"CRITICAL CONSTRAINT: Do not generate any headings and no bold text."`
  - Single bulk batch prompt export (no 100-item split), prefixed `01 `, `02 `, etc.
  - Dynamic karaoke spoken-word zoom set to `150%` (`{\fscx150\fscy150}`).
- **Resolved Bugs (for regression awareness):**
  - Prevented UI freeze on Next button by guarding `PromptGrid.load_scenes(scenes, force=False)` and avoiding duplicate signal cascades.
  - Replaced quadratic `SequenceMatcher` alignment with O(N) anchor-based monotonic aligner + clamped word indices.
  - Fixed `AssetManager.auto_bind_images_to_scenes()` filename clashing for continuation batches.
  - Removed fallback forcing `environments[0]` onto unrelated scenes in `Stage2VisualStoryboard._enrich_scenes_with_intelligence`.

---

## 3. Current Goal & Session Log
- **User Goal (2026-12-05):**
  - Analyze the current app and create `memory.md` (keep updated after every user message and assistant reply).
  - Clean up irrelevant files and old chat history files (retaining needed info in `memory.md`).
  - Analyze 3 GitHub map animation repositories:
    1. `https://github.com/21prnv/mapcast`
    2. `https://github.com/bouclem/OpenAnimateMyMaps`
    3. `https://github.com/tri-ctrl/Video-GeoMap-Animator`
  - Download, install, and test them in a **separate folder** (do NOT modify any existing app code).
  - Create a short ~1-minute explainer video from each repo's script/pipeline to compare quality, then recommend the best one for integrating map animations into the app when needed.
- **Active Visual Style Preference (2026-12-05):**
  - User's primary image style is **Century-Old Photographs** (`century_old_photograph`): faded sepia / archival monochrome, naturally torn & chipped edges, random black dust dots/specks and vertical scratches/lines.
  - Niche: **Century-old history topics** (e.g. historical events, wars, expeditions, disasters, borders, ships/trains/crowds).
  - User liked the **3D/event style** (train/scene close-ups) of `Video-GeoMap-Animator` and wants to know how to **combine `mapcast` + `Video-GeoMap-Animator`** (and/or customize/extend them) for century-old history videos.
- **User Visual Feedback (2026-12-05):**
  - **Liked:** `Video-GeoMap-Animator` `oldatlas` theme + `oldfilm` subtle sepia/grain overlay (from `04` video) and the side-appearing year/title banner (`newsbox` `look: 'banner'`).
  - **Disliked / Fix:** Do NOT add torn edges to videos (torn edges are for still images only). Do NOT add heavy black dots. Avoid putting mismatched layers (`flood` + `wildfire` together) without narration. Ensure all labels/text have high contrast and never overflow their boxes.
  - **Repo Decision:** Deleted `OpenAnimateMyMaps`; keeping **`mapcast`** + **`Video-GeoMap-Animator`** as the two-repo hybrid stack.
- **Project Case Study:** `projects/Picture_two_neighboring_northern_20261202_1136` (361 scenes, 1673.5s / ~27.9 min, Norway vs. Russia oil fortune).
  - **83 map/data/event-relevant scenes** identified for switching from still images to map animations:
    - Macro/Geography (`mapcast` `paper` + `mono`): `#037` Divided split map (Norway vs. Russia), `#057` Historical map of Scandinavia, `#073` Baltic Sea map, `#094` Global oil map (`globe`/`data`), `#107` Soviet oil map.
    - Routes/3D/Events/Charts (`Video-GeoMap-Animator` `oldatlas` + `oldfilm`): `#020` Siberian pipeline construction (`line` draw), `#038` Oil derrick explosion (`strike`), `#093` Early oil tanker (`model3d` `builtin:tanker` along sea path), `#004`/`#005`/`#041` Sovereign wealth fund ledger (`chart`/counter).
- **Completed Render (2026-12-05):** `map_experiments/outputs/06_norway_russia_oil_hybrid.mp4` — 9-scene hybrid video (`1280x720`, `24fps`, `47.1s`) from `Picture_two_neighboring_northern_20261202_1136` combining `mapcast` (`paper` + `muted`) and `Video-GeoMap-Animator` (`oldatlas` + `oldfilm` + `newsbox` banners), unified with warm archival color balance (no torn edges, no heavy black dots).
  - **Architecture & Folder Placement (2026-12-05 — Production Integration):**
  - Deleted `map_experiments/` and moved the two required map engines into the app's own structure:
    - `app/engines/mapcast/` — Headless CLI/Node/Playwright renderer for macro geography (`globe`, `fly`, `push-in`, `paper` basemap, `data` choropleths).
    - `app/engines/geomap/` — Browser/Playwright WebGL+WebCodecs renderer (`Video-GeoMap-Animator`) for `oldatlas` + `oldfilm` + `newsbox` banners, animated routes/pipelines, 3D models, strikes, and charts.
  - **Pipeline Integration Design (No one-off `.mjs` scripts):**
    - **Stage 2 (Storyboard / Gemini):** Classify map-worthy scenes (`VisualScene.visual_modality = "tactical_map"`) and emit structured `map_spec` JSON (engine: `mapcast` or `geomap`, places/coords, duration, `newsbox` banner, offshore distance-line rule, `RUSSIA\n(Siberia)` sub-region rule).
    - **Stage 3 (Studio / Assets):** Skip still-image prompt generation for `tactical_map` scenes; instead, a single generic Python+Node/Playwright runner (`app/core/map_engine.py` + `app/engines/render_map_scene.mjs`) renders `projects/<id>/maps/scene_<id>.mp4` directly from each scene's `map_spec`.
    - **Stage 4 (`app/core/video_renderer.py`):** When a scene has a rendered map `.mp4` (instead of a still `.png`), scale/trim/normalize it to target FPS & resolution and splice it seamlessly with the Ken Burns image clips, transitions, audio, and 150% karaoke subtitles.
  - **GitHub:** Holding on pushing to GitHub for now per user instruction.
- **Implementation Completed & Verified (2026-12-05):**
  - `app/models/scene.py`: Added `map_spec`, `map_video_path`, and `is_map_scene` property on `VisualScene`.
  - `app/engines/render_map_scene.mjs` + `app/core/map_engine.py`: Single generic map runner (`mapcast` + `geomap` with ephemeral local server, `oldatlas` + `oldfilm` + `newsbox` banners, `RUSSIA\n(Siberia)` & offshore zoom guards).
  - `app/ai/narration_worker.py`: `BatchPromptGenerationWorker` routes `is_map_scene` items to `MapEngine.render_scene_map(...)` and skips Groq image-prompt expansion for them.
  - `app/core/export.py` & `app/ui/widgets/prompt_grid.py`: `export_to_prompts_only` & `Copy All Prompts` exclude all map-animation scenes and re-number only still-image prompts (`01 `, `02 `, ...).
  - `app/core/asset_manager.py` & `app/ui/widgets/images_panel.py`: `auto_bind_images_to_scenes` binds `map_video_path` to map scenes and maps sequential zip images 1-to-1 onto non-map scenes; UI displays `🗺 MAP` badge.
  - `app/core/video_renderer.py`: `render_video_sync` splices map `.mp4` segments alongside Ken Burns image segments with transitions, audio, and karaoke subtitles.
  - **Tests:** `python -m pytest tests/test_map_pipeline.py tests/test_4stage_pipeline.py -v` -> **12 passed in 7.94s**.
  - **Backup ZIP:** Created `promptbeast_with_maps_backup_20261205.zip` (clean source + `app/engines/`, excluding `node_modules/`, `.git/`, `projects/`, API keys) for expert review; prepared expert review brief.
  - **Expert Review Fixes Implemented (2026-12-05):**
    - Wired `is_map_scene` into `Stage3PromptGeneration.execute`, `CloudJobWorker`, and `SceneRegenerateWorker` (`MainWindow._on_retry_single_scene`), passing `maps_dir = <project_dir>/maps` and aspect dimensions.
    - Restored `visual_modality`, `map_spec`, `map_video_path`, `image_path`, `is_approved`, `generation_status` in `ProjectManager.load_project()`.
    - Excluded `000_thumb*`/`thumb*`/`cover*` in `AssetManager.scan_folder_for_images()`, preserved map metadata in `ImagesPanel._on_ai_auto_pace()` duration healing, and added map handling in `Stage4RenderingManager`.
    - Snapped `VideoRenderer.render_video_sync()` segment durations to cumulative frame indices (`round(sc.end * fps)`) + `format=yuv420p` + `bt709`/`tv` color range across map and image `.ts` segments.
    - Upgraded `Stage2VisualStoryboard._describe_scene_batch()` to emit `visual_modality` + `map_spec`, replaced `MapEngine` substring checks with `\b...\b` regexes + indoor negative guard, added SHA-256 spec-hash caching, `CREATE_NO_WINDOW`, and `--manifest` batch Playwright mode in `render_map_scene.mjs`.
    - Added `⇄ Map / Image` toggle + `🗺️ Play` button on Studio `PromptCardWidget`, and `🗺️ Render Pending Maps` + double-click preview in `ImagesPanel`.
    - **Tests:** `python -m pytest tests/test_map_pipeline.py tests/test_4stage_pipeline.py -v` -> **15 passed in 6.14s**.
    - **Backup ZIP:** Rebuilt `promptbeast_with_maps_backup_20261205.zip` (also excluding `user_settings.json` / API keys).
- **Retry & Single-Scene Fixes Completed (2026-12-05):**
  - Routed `Stage3PromptGenerator.regenerate_single_scene()` (`backend/pipeline/stage3_prompt_generation.py`) through full-Bible Stage 3 `execute()` (180–220w + Groq key rotation + `repair_and_parse_json`) and removed the silent 1-line fallback (now raises `RuntimeError` and keeps `generation_status = "error"`).
  - Updated `SceneRegenerateRequest` (`app/ai/schemas.py`), `SceneRegenerateWorker` (`app/ai/job_worker.py`), and `MainWindow._on_retry_single_scene()` (`app/ui/main_window.py`) to pass `bibles` and `aspect_ratio`.
  - Replaced `➕ Add Scene` in `PromptGridWidget` (`app/ui/widgets/prompt_grid.py`) with `🔄 Retry Failed (N)` (`retry_failed_requested` -> `MainWindow._on_retry_failed_prompts()` -> `CloudJobWorker(..., retry_failed_only=True)`), retrying ONLY error/skipped/1-line-stub scenes without touching already-generated ones.
  - **Tests:** `python -m pytest tests/test_map_pipeline.py tests/test_4stage_pipeline.py -v` -> **17 passed in 4.76s**.
  - **GitHub Push (2026-12-05):** Pushed integrated map animation pipeline, expert review fixes, and Retry Failed Prompts / single-scene retry fixes to `https://github.com/mianshahid-official/pb-with-maps.git` (`pb-with-maps/main`, commit `df4c9f1`).
- **Stage 2 Instant-Fallback Bug Fixed & Verified (2026-12-05):**
  - Escaped `{{"tab": "YEAR", "title": "...", "sub": "..."}}` in `backend/pipeline/stage2_visual_storyboard.py:352` (`_describe_scene_batch`).
  - Added regression test `test_stage2_describe_scene_batch_formats_prompt_and_parses_map_spec` in `tests/test_map_pipeline.py`.
  - **Tests:** `python -m pytest tests/test_map_pipeline.py tests/test_4stage_pipeline.py -v` -> **18 passed in 10.07s**.
- **Stage 1 Live Gemini JSON Failure Fixed (2026-12-05):**
  - Root cause: `Stage1StoryIntelligence.execute()` (`backend/pipeline/stage1_story_intelligence.py:229`) capped `max_tokens=3500`, truncating long-script Production Bibles mid-JSON, and `BaseInferenceEngine.repair_and_parse_json()` (`backend/inference/engine.py`) only tried shallow closing suffixes (`"]}"`, `"}]"`) instead of full stack-based bracket closure.
  - Fix: Increased Stage 1 `max_tokens` to `8192` and added general stack-based JSON truncation recovery in `repair_and_parse_json()`.
  - **Tests:** `python -m pytest tests/test_map_pipeline.py tests/test_4stage_pipeline.py -v` -> **19 passed in 5.80s**.
  - **GitHub:** Holding on pushing to GitHub for now.
  - **Visual QA Rules (from user feedback):**
    - **Siberia / Sub-region labels:** Never label all of Russia as `SIBERIA`. Instead, use `RUSSIA\n(Siberia)` (or highlight only Siberian oblasts via `region` + city marker).
    - **Offshore / Open-ocean scenes:** Never zoom into blank ocean. Zoom out far enough (`5.5–6.0`) to keep neighboring coastlines/countries visible at the edges, and draw a distance line showing kilometers from the nearest country/coast to the offshore point (e.g., `~300 km from Norway`).
  1. `map_experiments/outputs/04_geomap_history_features.mp4` — 5-scene Historical Features Showcase (`1280x720`, `24fps`, `62.5s`, `26.8 MB`) on `oldatlas` + `oldfilm`:
     - Scene 1: `capture` advancing front + `crowd` marching soldiers + `1915` banner.
     - Scene 2: `flood` + `wildfire` + `strike` blast + quake ripple + `NOV 1918` date stamp.
     - Scene 3: `matchcut` newspaper/magazine/web/tags + `photofx` Polaroid stack.
     - Scene 4: `compare` Before/After archival swipe (`1910` vs `1924`).
     - Scene 5: `model3d` (`builtin:freight` 3D locomotive along railway path).
  2. `map_experiments/outputs/05_hybrid_century_old_history.mp4` — Hybrid `mapcast` + `Video-GeoMap-Animator` + FFmpeg Century-Old Photograph video (`1280x720`, `24fps`, unified with `map_experiments/assets/torn_frame_1280x720.png` torn edges + black dust dots/lines + sepia/grain).
- **Recommended Hybrid Strategy (2026-12-05):**
  - **Mix `mapcast` + `Video-GeoMap-Animator` + FFmpeg:**
    1. Use **`mapcast`** (`basemap: "paper"`, `mono`) for fast, 100% automated macro scenes (globe dives, country/border highlights, flights, data maps).
    2. Use **`Video-GeoMap-Animator`** (with `Old Atlas` / `Treasure` / `Ink Wash` themes + `oldfilm` sepia/scratches effect + custom `.glb` models / `capture` battle fronts / `people` / `flood` / `fire` / newspaper cutouts) for hero 3D historical event close-ups, automated via Playwright if desired.
    3. Unify all clips (still images + `mapcast` + `Video-GeoMap-Animator`) in FFmpeg with a shared Century-Old Photograph overlay (sepia, dust dots, scratches, and torn-edge frame).
  - `mapcast` (`21prnv/mapcast`): **VERIFIED & RECOMMENDED** for Script Beanie integration.
    - Rendered `map_experiments/outputs/01_mapcast_explainer_60s.mp4` (1280x720, 24fps, 60.0s, 34.6 MB).
    - Rendered `map_experiments/outputs/01b_mapcast_century_old_style.mp4` (1280x720, 24fps, 15.0s) using `paper` basemap + `mono` + FFmpeg sepia/grain/vignette to match `century_old_photograph`.
    - Pros: Headless CLI (`npx mapcast render scene.json -o out.mp4`), Node API, and MCP server; zero UI needed; native `paper` parchment basemap + `mono`/`muted` grading + vignette; built-in globe dive, fly-to, flags, data choropleths, 4,500+ states/provinces.
  - `OpenAnimateMyMaps` (`bouclem/OpenAnimateMyMaps`): **VERIFIED** (2nd place — best interactive GUI studio, harder to automate).
    - Rendered `map_experiments/outputs/02_openamm_explainer_60s.mp4` (1280x720, 24fps, 62.0s, 22.5 MB) via Next.js `:3099` + Playwright (D3D11 GPU) + WebCodecs.
    - Pros: Rich interactive timeline studio, curved arrows, animated fills/borders/chase, 3D models, war/history polygons.
    - Cons: Requires Next.js server + browser WebCodecs export; no headless CLI; no built-in parchment/vintage basemap.
  - `Video-GeoMap-Animator` (`tri-ctrl/Video-GeoMap-Animator`): **VERIFIED (Local User Configured)**
    - Configured `js/auth-config.js` (`mode: 'local'`) and `auth/users.json` (user `shahid`, role `admin`, PBKDF2-SHA256).
    - Rendered `map_experiments/outputs/03_geomap_explainer_60s.mp4` (1280x720, 24fps, 44.4s / 4 scenes, 18.7 MB) via Auto-video + Playwright (D3D11 GPU) + WebCodecs in 2m32s.
    - Pros: Incredible breadth of features (Auto-video from 1 sentence, 3D models/train collisions, news-explainer panels, Old Atlas/Blueprint/Treasure themes, film grain/VHS effects, SFX).
    - Cons: Browser-only UI (requires running HTTP server + WebCodecs browser), no headless CLI or JSON-to-MP4 API for direct Python subprocess integration.
- **Studio Empty Grid & `JobCreateRequest.aspect_ratio` Fixed (2026-12-05):**
  - **User reported:** (1) Clicking Next onto Studio showed an empty grid (`425 Scenes Planned`) with one empty card shell in the top-left; (2) Clicking `Retry Failed (425)` raised `AttributeError: 'JobCreateRequest' object has no attribute 'aspect_ratio'`; (3) Asked which scenes in the 425-scene Botswana vs. Zimbabwe storyboard will generate map videos.
  - **Root causes & fixes:**
    - `PromptCardWidget._build_card` (`app/ui/widgets/prompt_grid.py:269,277`) connected `toggle_btn` and `prev_btn` to `_on_toggle_modality` and `_on_preview_map`, which were missing from `PromptCardWidget`, crashing on the 1st card and leaving the grid empty. Implemented `_on_toggle_modality()` and `_on_preview_map()` on `PromptCardWidget`.
    - Added `aspect_ratio: str = "16:9"` to `JobCreateRequest` (`app/ai/schemas.py`) and used `getattr(self.request, "aspect_ratio", "16:9")` in `CloudJobWorker.run()` (`app/ai/job_worker.py`).
    - Updated `NarrationWorkflowPanel._auto_sync_storyboard()` (`app/ui/widgets/narration_workflow_panel.py`) to preserve `visual_modality` and `map_spec` across re-syncs.
  - **Tests:** `python -m pytest tests/test_map_pipeline.py tests/test_4stage_pipeline.py -v` -> **21 passed in 6.53s**.
- **451-Scene Taiwan vs. Philippines Storyboard Analysis (2026-12-05):**
  - Identified 9 macro map scenes (`53`, `64`, `79`, `124`, `131`, `387`, `399`, `442`, `443`) + noted why pasted storyboards default to `cinematic_scene` until toggled or generated by Stage 2, and how `Stage3PromptGeneration.execute()` partitions `map_scenes` (`.mp4` via `MapEngine`) vs `image_scenes` (Groq prompts).
- **`MapEngine.normalize_map_spec` String Highlight Crash Fixed (2026-12-05):**
  - Root cause: Stage 2 LLM returned string elements inside `highlights` (e.g. `["Taiwan", "Philippines"]`) instead of dicts, causing `dict(h)` in `app/core/map_engine.py:136` to raise `ValueError: dictionary update sequence element #0 has length 1; 2 is required`.
  - Fix: Normalized string `highlights` entries to `{"country": name, "label": name.upper(), "color": "#B91C1C"}` and guarded `camera` / `effects` types in `MapEngine.normalize_map_spec()`.
- **Recovery Dialog Fix (2026-12-05):**
  - Updated `MainWindow._check_project_recovery()` (`app/ui/main_window.py:3405`) so **Resume Generation** resumes directly in Studio via `_on_retry_failed_prompts()` when `scenes` exist, or clears stale `.job_in_progress.json` with a clear message when neither `scenes` nor `story_raw_text` was saved before the crash.
- **Batch Map Render Exit Code 1 Fixed & E2E Verified (2026-12-05):**
  - Root cause: Stage 2 LLM `map_spec.highlights` can contain historical or non-country names (e.g. `"Zululand"`, `"Luzon Strait"`), which caused `mapcast`'s `findCountry()` (`app/engines/mapcast/src/geo.js:39`) to throw `Unknown country "..."` and exit with code 1 (and `MapEngine.render_all_map_scenes` silently dropped Node stderr).
  - Fix: Added historical/regional aliases in `MapEngine.normalize_map_spec()` (`app/core/map_engine.py`), pre-filtered unknown `mapcast` countries with safe fallback + camera/duration clamping in `app/engines/render_map_scene.mjs`, and included trailing Node logs in `MapEngine.render_all_map_scenes()` errors.
  - **E2E Verified:** Rendered 2 real `.mp4` map scenes (`Zululand` + `Atlantis` fallback) via `MapEngine.render_all_map_scenes()` (`RENDERED: 2 exists1: True exists2: True`, exit code 0).
- **Stage 3 Groq Map Director Added (2026-12-05):**
  - Inspected `projects/In_1966_if_you_20261205_1609/maps/scene_043.mp4` frames and confirmed it was a static/blank fallback because Stage 2 emitted vague/unlabeled `map_spec`s and `"push-in"` camera.
  - Added `MapEngine.direct_map_spec_with_llm()` (`app/core/map_engine.py`) and wired it into `Stage3PromptGeneration.execute()` (`backend/pipeline/stage3_prompt_generation.py:187`), sending each `tactical_map` scene's visual description, narration, story context, and visual style to Groq with `mapcast` + `geomap` direction rules (arrows, pins, labels, banners, active `fly`/`zoom-in`/`globe`/3D camera sweeps).
  - Upgraded `normalize_map_spec()` so `"push-in"`/`"static"` auto-upgrades to `"fly"`/`"zoom-in"`, and added `if (lSpec.anim) ly.anim = lSpec.anim;` in `app/engines/render_map_scene.mjs`.
- **Fixed Silent `json_mode=True` TypeError in Map Director (2026-12-05):**
  - Inspected `projects/In_1966_if_you_20261205_1646/maps/scene_011.mp4`, `019`, `034` — all showed Cyprus (Akrotiri/Dhekelia UK fallback) because `BaseInferenceEngine.generate_text()` does not accept `json_mode=True`, causing `direct_map_spec_with_llm()` to raise `TypeError` and fall back silently.
  - Removed `json_mode=True` from `MapEngine.direct_map_spec_with_llm()`, expanded `KNOWN_PLACES` with Botswana/Zimbabwe/South Africa/Taiwan/Philippines/etc., and updated the mock test signature to match `BaseInferenceEngine.generate_text`.
- **Parallel Map + Prompt Execution & Dual Progress Bars (2026-12-05):**
  - Fixed `NameError: name 'Path' is not defined` in `app/ui/widgets/prompt_grid.py` (`is_failed_or_incomplete_scene`).
  - Updated `Stage3PromptGeneration.execute()` (`backend/pipeline/stage3_prompt_generation.py`) to run `_run_map_pipeline()` and `_run_image_pipeline()` concurrently via `ThreadPoolExecutor(max_workers=2)` when both exist, prefixing progress updates with `[MAP]` and `[PROMPTS]`.
  - Added a second live progress bar (`map_progress_row` / `map_progress_bar`) inside `PromptGridWidget` (`app/ui/widgets/prompt_grid.py`) so map animations and prompt expansion display independent live progress bars simultaneously.
- **All 8 Tier-1 Documentary Modules Implemented & E2E Verified (2026-12-05):**
  - **Playwright + FFmpeg Motion Graphics (`app/core/motion_engine.py`, `app/engines/render_motion_scene.mjs`):**
    - `#1 Document Highlighter` (`historical_document`) — aged parchment clipping with sweeping ink highlighter.
    - `#9 Redacted / Declassified Reveal` (`historical_document` secret/martial-law cues) — peeling black redaction bar + `DECLASSIFIED` / `MARTIAL LAW` stamp slam.
    - `#5 Stat Counters & Timelines` (`data_counter` / `infographic_chart`) — rolling counter + animated bars + year timeline scrubber.
    - Wired into `Stage3PromptGeneration` (`_run_map_pipeline()`), `VisualScene` (`motion_spec`, `motion_video_path`), `StoryboardExporter`, and `ProjectManager`.
  - **FFmpeg + Pillow Documentary Effects (`app/core/doc_effects.py`, `app/core/video_renderer.py`):**
    - `#6 Ink Rubber-Stamps & Typewriter Lower Thirds`, `#8 Photo Pile` (3+ consecutive short still images), `#12 Before/After Slider Wipe` (per-frame `overlay=x`), `#16 Magnesium Flashbulb` (`eq=brightness` decay), and `#7 Global Cohesion` (`noise` grain + `build_foley_wav()` room tone, parchment unfolds, and shutter transients mixed via `amix`).
  - **Tests:** `python -m pytest tests/test_tier1_effects.py tests/test_map_pipeline.py tests/test_4stage_pipeline.py -q` -> **27 passed in 24.70s** (including real Playwright + FFmpeg 9 E2E video render).
- **Rate-Limit Early-Exit & Accurate Studio Banner (2026-12-05):**
  - Updated `Stage3PromptGeneration.execute()` (`backend/pipeline/stage3_prompt_generation.py`) to stop Pass 1 & skip Pass 2 after 2 consecutive rate-limited empty batches instead of hammering Groq 390 times in 1s.
  - Updated `MainWindow._on_sidebar_nav_changed("studio")` (`app/ui/main_window.py:1162`) to show accurate `{ok_cnt}/{num} Prompts Ready | {failed_cnt} Rate-Limited / Failed` instead of falsely claiming all prompts are ready.
- **Automatic Groq -> Gemini Failover in Stage 3 (2026-12-05):**
  - Updated `GeminiEngine` (`app/ai/gemini_engine.py`) to inherit `BaseInferenceEngine` and expose `current_effective_max_tokens(baseline=8192) -> 8192`, enabling `15` scenes per batch.
  - Updated `Stage3PromptGeneration.execute()` (`backend/pipeline/stage3_prompt_generation.py`) to automatically fail over to `GeminiEngine` (`15` scenes/batch) when `GroqEngine` hits rate-limit exhaustion, and use `active_engine` for Pass 2 & Second-Pass QC.
  - **Tests:** `python -m pytest tests/test_core_fixes.py tests/test_tier1_effects.py tests/test_map_pipeline.py tests/test_4stage_pipeline.py -q` -> **62 passed**.
- **Second-Pass QC & System Prompt Fixes (2026-12-05):**
  - Root cause of `"QC Pass: Rewriting 390 similar/Bible-flagged prompts (batch 111/195)"`: `image_prompt_generation.txt` instructed `2 to 4 concise descriptive sentences` (~80–120w), while `_find_qc_flagged_scenes()` (`backend/pipeline/stage3_prompt_generation.py:651`) flagged every prompt `< 145` words AND failed to skip `[Prompt Generation Skipped]` / map scenes, plus `_run_second_pass_qc()` hardcoded `min(2, ...)` batch size.
  - Fixes: Skipped map/skipped/placeholder scenes in `_find_qc_flagged_scenes()`, lowered word floor from `145` to `55`, raised duplicate Jaccard threshold from `0.55` to `0.72`, scaled `_run_second_pass_qc()` batch size via `derive_stage3_batch_size(engine, 10)` (so Gemini uses `10` instead of `2`), and cleaned hardcoded zombie/hoodie boilerplate out of `config/system_prompts/image_prompt_generation.txt`.
