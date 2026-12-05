"""
Production Map Animation Engine for Script Beanie.
Renders tactical_map scenes into MP4 video clips using app/engines/render_map_scene.mjs
(backed by mapcast for macro geography and Video-GeoMap-Animator for hero 3D/route/chart scenes).
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from app.models.scene import VisualScene


ENGINES_DIR = Path(__file__).resolve().parent.parent / "engines"
RUNNER_SCRIPT = ENGINES_DIR / "render_map_scene.mjs"
MAPCAST_ENTRY = ENGINES_DIR / "mapcast" / "src" / "render.js"
MAPCAST_MODULES = ENGINES_DIR / "mapcast" / "node_modules"
GEOMAP_ENTRY = ENGINES_DIR / "geomap" / "index.html"


# Compiled word-boundary trigger regexes (prevents false positives like 'ownership' or 'railroaded')
_RE_PIPELINE = re.compile(r"\b(pipeline|pipelines|rail|railway|railroad|corridor|trade route|marched|marching|troop movement|advancing front)\b", re.I)
_RE_BLAST = re.compile(r"\b(explosion|blast|blowout|airstrike|bombardment|detonation|derrick explosion)\b", re.I)
_RE_SHIP = re.compile(r"\b(tanker|oil tanker|warship|cargo ship|naval fleet|steamer|steamship|voyage)\b", re.I)
_RE_CHART = re.compile(r"\b(sovereign wealth fund|pension fund|gdp|trillion|billion|economic ledger|choropleth)\b", re.I)
_RE_INDOOR_PORTRAIT = re.compile(r"\b(close-up|facial expression|desk|office|chandelier|whisper|smiles|tears|eyebrows|sitting at)\b", re.I)


# Heuristic geographic gazetteer for automatic fallback spec inference
KNOWN_PLACES: Dict[str, Tuple[str, Tuple[float, float]]] = {
    "norway": ("Norway", (10.75, 59.91)),
    "oslo": ("Norway", (10.75, 59.91)),
    "scandinavia": ("Norway", (13.0, 62.0)),
    "russia": ("Russia", (37.62, 55.75)),
    "soviet": ("Russia", (37.62, 55.75)),
    "moscow": ("Russia", (37.62, 55.75)),
    "siberia": ("Russia", (73.4, 61.25)),
    "sweden": ("Sweden", (18.06, 59.33)),
    "finland": ("Finland", (24.94, 60.17)),
    "baltic": ("Sweden", (19.5, 58.5)),
    "egypt": ("Egypt", (31.24, 30.04)),
    "suez": ("Egypt", (32.35, 30.58)),
    "france": ("France", (2.35, 48.85)),
    "paris": ("France", (2.35, 48.85)),
    "italy": ("Italy", (12.49, 41.89)),
    "rome": ("Italy", (12.49, 41.89)),
    "greece": ("Greece", (23.72, 37.98)),
    "germany": ("Germany", (13.40, 52.52)),
    "united kingdom": ("United Kingdom", (-0.12, 51.50)),
    "britain": ("United Kingdom", (-0.12, 51.50)),
    "london": ("United Kingdom", (-0.12, 51.50)),
    "india": ("India", (77.21, 28.61)),
    "china": ("China", (116.40, 39.90)),
    "united states": ("United States", (-77.04, 38.90)),
    "saudi arabia": ("Saudi Arabia", (46.67, 24.71)),
    "turkey": ("Turkey", (32.85, 39.93)),
    "ukraine": ("Ukraine", (30.52, 50.45)),
    "poland": ("Poland", (21.01, 52.23)),
    "spain": ("Spain", (-3.70, 40.42)),
    "japan": ("Japan", (139.69, 35.69)),
    "brazil": ("Brazil", (-47.88, -15.79)),
}


class MapEngine:
    """Orchestrates headless map animation rendering for tactical_map scenes."""

    @staticmethod
    def is_available() -> bool:
        """Returns True if Node.js, FFmpeg, mapcast + node_modules, and the runner are available."""
        return (
            shutil.which("node") is not None
            and shutil.which("ffmpeg") is not None
            and RUNNER_SCRIPT.exists()
            and MAPCAST_ENTRY.exists()
            and MAPCAST_MODULES.exists()
        )

    @staticmethod
    def dimensions_for_aspect(aspect_ratio: str = "16:9") -> Tuple[int, int]:
        ar = str(aspect_ratio or "16:9").strip()
        if "9:16" in ar:
            return (720, 1280)
        if "1:1" in ar:
            return (720, 720)
        if "4:5" in ar:
            return (720, 900)
        return (1280, 720)

    @staticmethod
    def _spec_hash(spec: Dict[str, Any]) -> str:
        payload = json.dumps(spec, sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]

    @staticmethod
    def _subprocess_kwargs() -> Dict[str, Any]:
        kw: Dict[str, Any] = {}
        if sys.platform == "win32":
            kw["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
        return kw

    @staticmethod
    def normalize_map_spec(spec: Dict[str, Any], scene: VisualScene) -> Dict[str, Any]:
        """
        Enforces project-wide visual quality & geographic accuracy rules on a map_spec:
          - Never label all of Russia as 'SIBERIA'; use 'RUSSIA\\n(Siberia)'.
          - Keep neighboring coastlines visible on offshore scenes (zoom <= 6.2).
          - Ensure consistent paper/oldatlas archival styling (no torn edges, no heavy dots).
          - Keep scene duration synchronized to VisualScene.duration.
        """
        out = dict(spec or {})
        out["duration"] = max(1.5, float(scene.duration or out.get("duration") or 5.0))
        out.setdefault("width", 1280)
        out.setdefault("height", 720)
        out.setdefault("fps", 24)

        if out.get("engine") == "geomap":
            out.setdefault("theme", "oldatlas")
            cam = dict(out.get("camera") or {})
            if cam.get("offshore") and float(cam.get("zoomA", 6.0)) > 6.2:
                cam["zoomA"] = 5.6
                cam["zoomB"] = min(float(cam.get("zoomB", 6.0)), 6.0)
            out["camera"] = cam
        else:
            out["engine"] = "mapcast"
            out.setdefault("basemap", "paper")
            out.setdefault("camera", "push-in")
            out.setdefault("effects", {"grade": "muted", "vignette": 0.45, "borders": True})
            highlights = []
            for h in out.get("highlights") or []:
                hc = dict(h)
                c_name = str(hc.get("country", "")).strip()
                lbl = str(hc.get("label", "") or "")
                if c_name.lower() == "russia" and "siberia" in lbl.lower() and "russia" not in lbl.lower():
                    hc["label"] = "RUSSIA\n(Siberia)"
                highlights.append(hc)
            if highlights:
                out["highlights"] = highlights

        return out

    @classmethod
    def infer_map_spec(cls, scene: VisualScene) -> Dict[str, Any]:
        """
        Builds a normalized map_spec from scene.map_spec if present, or infers one
        from the scene's narration_excerpt, visual_subject, and environment.
        """
        if scene.map_spec:
            return cls.normalize_map_spec(scene.map_spec, scene)

        text = f"{scene.visual_subject} {scene.visual_description} {scene.narration_excerpt} {scene.environment}".lower()
        dur = max(1.5, float(scene.duration or 5.0))

        matched_countries: List[Tuple[str, Tuple[float, float]]] = []
        seen_names = set()
        for kw, (cname, ll) in KNOWN_PLACES.items():
            if re.search(rf"\b{re.escape(kw)}\b", text) and cname not in seen_names:
                seen_names.add(cname)
                matched_countries.append((cname, ll))

        is_indoor = bool(_RE_INDOOR_PORTRAIT.search(text) and getattr(scene, "character_ids", None))
        is_pipeline = not is_indoor and bool(_RE_PIPELINE.search(text))
        is_blast = not is_indoor and bool(_RE_BLAST.search(text))
        is_ship = not is_indoor and bool(_RE_SHIP.search(text))
        is_chart = not is_indoor and bool(_RE_CHART.search(text))

        if GEOMAP_ENTRY.exists() and (is_pipeline or is_blast or is_ship or is_chart):
            center = matched_countries[0][1] if matched_countries else (10.75, 59.91)
            layers: List[Dict[str, Any]] = []
            title = (scene.visual_subject or "HISTORICAL MAP")[:32].upper()
            year_m = re.search(r"\b(1[789]\d{2}|20[0-2]\d)\b", text)
            tab = year_m.group(1) if year_m else "ARCHIVE"

            if is_blast:
                layers.append({"kind": "point", "geom": {"type": "Point", "coordinates": list(center)}, "start": 0.4, "style": {"marker": "ring", "color": "#8C2D19", "effect": "ripple", "size": 1.3, "label": title}})
                layers.append({"kind": "strike", "geom": {"type": "Point", "coordinates": list(center)}, "start": 1.2, "duration": min(3.8, dur * 0.65), "style": {"size": 1.4, "scorch": True, "flash": True}})
                zoom_a, zoom_b = 5.6, 6.0
            elif is_ship:
                p2 = [center[0] + 2.5, center[1] + 1.2]
                coords = [list(center), p2]
                layers.append({"kind": "line", "geom": {"type": "LineString", "coordinates": coords}, "start": 0.2, "duration": 1.5, "style": {"color": "#2B5B84", "width": 3, "dash": "dashed", "arrow": False}})
                layers.append({"kind": "model3d", "geom": {"type": "LineString", "coordinates": coords}, "start": 0.4, "duration": max(2.0, dur - 0.8), "style": {"source": "builtin:tanker", "color": "#2B5B84", "size": 1.5, "sizeMode": "screen", "motion": "move", "followPath": True}})
                zoom_a, zoom_b = 5.8, 6.2
            elif is_chart:
                layers.append({"kind": "point", "geom": {"type": "Point", "coordinates": list(center)}, "start": 0.4, "style": {"marker": "dot", "color": "#2B5B84", "effect": "pulse", "size": 1.2, "label": title}})
                layers.append({"kind": "chart", "geom": None, "start": 0.7, "duration": 2.0, "hold": max(1.0, dur - 2.8), "style": {"type": "bar", "title": title, "data": "Phase 1: 12\nPhase 2: 48\nPhase 3: 135\nPhase 4: 320", "position": "bottom-right", "accent": "#2B5B84"}})
                zoom_a, zoom_b = 4.8, 5.2
            else:
                p2 = matched_countries[1][1] if len(matched_countries) > 1 else [center[0] - 12.0, center[1] - 4.0]
                coords = [list(center), list(p2)]
                layers.append({"kind": "line", "geom": {"type": "LineString", "coordinates": coords}, "start": 0.5, "duration": max(2.0, dur * 0.7), "style": {"color": "#8C2D19", "width": 5, "dash": "solid", "arrow": True, "glow": True}})
                zoom_a, zoom_b = 4.0, 4.5

            return cls.normalize_map_spec(
                {
                    "engine": "geomap",
                    "theme": "oldatlas",
                    "title": title,
                    "camera": {
                        "centerA": list(center),
                        "centerB": [center[0] + 0.6, center[1] + 0.3],
                        "zoomA": zoom_a,
                        "zoomB": zoom_b,
                        "pitch": 30,
                        "bearing": 0,
                        "offshore": is_blast or is_ship,
                    },
                    "layers": layers,
                    "banner": {"tab": tab, "title": title, "sub": (scene.narration_excerpt or "")[:48]},
                },
                scene,
            )

        if not matched_countries:
            matched_countries = [("Norway", (10.75, 59.91)), ("Russia", (37.62, 55.75))]

        palette = ["#2B5B84", "#8C2D19", "#6E6252", "#B8860B"]
        highlights = []
        for idx, (cname, _) in enumerate(matched_countries[:4]):
            lbl = "RUSSIA\n(Siberia)" if cname == "Russia" and "siberia" in text else cname.upper()
            highlights.append({"country": cname, "style": "highlight" if len(matched_countries) <= 2 else "solid", "color": palette[idx % len(palette)], "label": lbl})

        camera = "globe" if re.search(r"\b(global|world)\b", text) else ("fly" if len(highlights) >= 3 else "push-in")
        return cls.normalize_map_spec(
            {
                "engine": "mapcast",
                "basemap": "paper",
                "camera": camera,
                "effects": {"grade": "muted", "vignette": 0.45, "borders": True},
                "highlights": highlights,
            },
            scene,
        )

    @classmethod
    def _prepare_spec(cls, scene: VisualScene, width: int, height: int, fps: int) -> Dict[str, Any]:
        spec = cls.infer_map_spec(scene)
        spec["width"] = width
        spec["height"] = height
        spec["fps"] = fps
        scene.map_spec = spec
        return spec

    @classmethod
    def render_scene_map(
        cls,
        scene: VisualScene,
        maps_dir: Path,
        width: int = 1280,
        height: int = 720,
        fps: int = 24,
        force: bool = False,
    ) -> Optional[str]:
        """Renders a single tactical_map scene to maps_dir/scene_<scene_id>.mp4 with hash caching."""
        if not cls.is_available():
            raise RuntimeError("MapEngine unavailable: ensure node, ffmpeg, and app/engines/mapcast/node_modules exist.")

        maps_dir.mkdir(parents=True, exist_ok=True)
        out_mp4 = (maps_dir / f"scene_{scene.scene_id}.mp4").resolve()
        hash_file = out_mp4.with_suffix(".mp4.sha256")

        spec = cls._prepare_spec(scene, width, height, fps)
        spec_digest = cls._spec_hash(spec)

        if (
            not force
            and out_mp4.exists()
            and out_mp4.stat().st_size > 0
            and hash_file.exists()
            and hash_file.read_text(encoding="utf-8").strip() == spec_digest
        ):
            scene.map_video_path = str(out_mp4)
            scene.generation_status = "generated"
            return str(out_mp4)

        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
            json.dump(spec, tf, indent=2)
            spec_path = Path(tf.name)

        try:
            proc = subprocess.run(
                ["node", str(RUNNER_SCRIPT), str(spec_path), str(out_mp4)],
                cwd=str(ENGINES_DIR.parent.parent),
                capture_output=True,
                text=True,
                timeout=300,
                **cls._subprocess_kwargs(),
            )
            if proc.returncode != 0 or not out_mp4.exists():
                raise RuntimeError(f"Map render failed for Scene {scene.scene_id}:\n{proc.stderr or proc.stdout}")
            hash_file.write_text(spec_digest, encoding="utf-8")
        finally:
            spec_path.unlink(missing_ok=True)

        scene.map_video_path = str(out_mp4)
        scene.generation_status = "generated"
        return str(out_mp4)

    @classmethod
    def render_all_map_scenes(
        cls,
        scenes: List[VisualScene],
        maps_dir: Path,
        width: int = 1280,
        height: int = 720,
        fps: int = 24,
        force: bool = False,
        progress_callback: Optional[Callable[[int, int, str], None]] = None,
    ) -> int:
        """
        Renders all is_map_scene items using a single batch Playwright manifest
        (reusing one Chromium instance and HTTP server across all scenes).
        """
        map_scenes = [s for s in scenes if s.is_map_scene]
        if not map_scenes:
            return 0
        if not cls.is_available():
            raise RuntimeError("MapEngine unavailable: ensure node, ffmpeg, and app/engines/mapcast/node_modules exist.")

        maps_dir.mkdir(parents=True, exist_ok=True)
        jobs: List[Dict[str, Any]] = []
        pending_scenes: Dict[str, Tuple[VisualScene, Path, str]] = {}
        cached_count = 0

        for sc in map_scenes:
            out_mp4 = (maps_dir / f"scene_{sc.scene_id}.mp4").resolve()
            hash_file = out_mp4.with_suffix(".mp4.sha256")
            spec = cls._prepare_spec(sc, width, height, fps)
            digest = cls._spec_hash(spec)

            if (
                not force
                and out_mp4.exists()
                and out_mp4.stat().st_size > 0
                and hash_file.exists()
                and hash_file.read_text(encoding="utf-8").strip() == digest
            ):
                sc.map_video_path = str(out_mp4)
                sc.generation_status = "generated"
                cached_count += 1
            else:
                jobs.append({"scene_id": sc.scene_id, "spec": spec, "output": str(out_mp4)})
                pending_scenes[sc.scene_id] = (sc, hash_file, digest)

        if not jobs:
            if progress_callback:
                progress_callback(len(map_scenes), len(map_scenes), f"All {cached_count} map animation(s) loaded from cache.")
            return cached_count

        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as mf:
            json.dump(jobs, mf, indent=2)
            manifest_path = Path(mf.name)

        done = cached_count
        total = len(map_scenes)
        try:
            proc = subprocess.Popen(
                ["node", str(RUNNER_SCRIPT), "--manifest", str(manifest_path)],
                cwd=str(ENGINES_DIR.parent.parent),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                **cls._subprocess_kwargs(),
            )
            assert proc.stdout is not None
            for line in proc.stdout:
                line = line.strip()
                if not line:
                    continue
                try:
                    evt = json.loads(line)
                    sid = evt.get("scene_id")
                    if sid in pending_scenes and evt.get("status") == "ok":
                        sc_obj, h_file, digest = pending_scenes[sid]
                        sc_obj.map_video_path = evt["path"]
                        sc_obj.generation_status = "generated"
                        h_file.write_text(digest, encoding="utf-8")
                        done += 1
                        if progress_callback:
                            progress_callback(done, total, f"Rendered map animation {done}/{total} (Scene #{sid})")
                except json.JSONDecodeError:
                    pass
            ret = proc.wait(timeout=max(300, len(jobs) * 180))
            if ret != 0:
                raise RuntimeError(f"Batch map render exited with code {ret}")
        finally:
            manifest_path.unlink(missing_ok=True)

        return done
