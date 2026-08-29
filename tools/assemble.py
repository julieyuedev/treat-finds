#!/usr/bin/env python3
"""Assemble a rough cut from an EDL and a folder of Pocket 4 clips.

The point is NOT to produce a finished reel. It is to do the part Julie should
never spend an evening on -- watching 40 minutes of footage to find the 8 usable
seconds, trimming each beat, ordering them, and typing the captions -- and hand
back something she opens in CapCut with the structure already correct.

Two outputs matter, and they are for two different jobs:

  clips/    trimmed, numbered, named by beat. Import the FOLDER into CapCut and
            they land on the timeline in shoot order, already cut. This is the
            one she actually edits.
  roughcut.mp4
            the same clips concatenated. Not for editing -- for watching once to
            see whether the story works before she spends 20 minutes on it.

Usage:
  python3 tools/assemble.py edl.json --raw ./raw --out ./out
  python3 tools/assemble.py edl.json --sheet-only     # no render, just the plan
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path


def ffmpeg_bin() -> str:
    """Prefer a system ffmpeg; fall back to the pip-installed static binary."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg
    except ImportError:
        sys.exit("No ffmpeg. Either install it, or: pip install imageio-ffmpeg")
    return imageio_ffmpeg.get_ffmpeg_exe()


def tc(seconds: float) -> str:
    """Seconds -> SRT timestamp."""
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def parse_time(value) -> float:
    """Accept 3.5, "3.5", or "1:03.5" -- shoot notes get written both ways."""
    if isinstance(value, (int, float)):
        return float(value)
    parts = str(value).strip().split(":")
    total = 0.0
    for part in parts:
        total = total * 60 + float(part)
    return total


class Shot:
    def __init__(self, index: int, raw: dict):
        self.index = index
        self.id = raw.get("id") or f"shot{index:02d}"
        self.src = raw.get("src")
        self.start = parse_time(raw.get("in", 0))
        self.end = parse_time(raw["out"]) if raw.get("out") is not None else None
        self.label = raw.get("label", "")
        self.vo = raw.get("vo")
        self.text = raw.get("text")
        # A shot flagged `hold` is one the shoot script says must not be cut
        # inside -- the stir, the cream going in. Surfaced in the sheet so the
        # rule survives into the edit.
        self.hold = bool(raw.get("hold"))
        if self.end is not None and self.end <= self.start:
            raise ValueError(f"{self.id}: out ({self.end}) must be after in ({self.start})")

    @property
    def duration(self) -> float | None:
        return None if self.end is None else self.end - self.start

    @property
    def filename(self) -> str:
        return f"{self.index:02d}_{self.id}.mp4"


def build_filter(width: int, height: int) -> str:
    """Scale-and-crop to the target frame, then pad if the source is narrower.

    Cover, not fit: a horizontal clip gets centre-cropped to vertical rather
    than pillarboxed, because a black-barred clip on a reel reads as a mistake.
    """
    return (
        f"scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},setsar=1"
    )


def cut_shot(ff: str, shot: Shot, raw_dir: Path, clips_dir: Path,
             width: int, height: int, fps: int) -> Path:
    source = raw_dir / shot.src
    if not source.exists():
        sys.exit(f"{shot.id}: missing source clip {source}")
    dest = clips_dir / shot.filename
    cmd = [ff, "-y", "-loglevel", "error"]
    # -ss before -i seeks fast; re-encoding after keeps the cut frame-accurate.
    cmd += ["-ss", f"{shot.start:.3f}"]
    if shot.duration is not None:
        cmd += ["-t", f"{shot.duration:.3f}"]
    cmd += [
        "-i", str(source),
        "-vf", build_filter(width, height),
        "-r", str(fps),
        "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        str(dest),
    ]
    subprocess.run(cmd, check=True)
    return dest


def probe_duration(ff: str, path: Path) -> float:
    """Read a rendered clip's real duration. Trust the file, not the EDL --
    a shot whose `out` runs past the end of the source comes back short, and
    every caption after it would otherwise drift."""
    result = subprocess.run(
        [ff, "-i", str(path)], capture_output=True, text=True
    )
    for line in result.stderr.splitlines():
        if "Duration:" in line:
            stamp = line.split("Duration:")[1].split(",")[0].strip()
            return parse_time(stamp)
    return 0.0


def concat(ff: str, clips: list[Path], dest: Path) -> None:
    listing = dest.parent / "_concat.txt"
    listing.write_text("".join(f"file '{c.resolve()}'\n" for c in clips))
    subprocess.run(
        [ff, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
         "-i", str(listing), "-c", "copy", str(dest)],
        check=True,
    )
    listing.unlink()


def write_srt(shots: list[Shot], offsets: list[float], dest: Path) -> int:
    """One caption per shot that carries a VO line, timed to that shot on the
    assembled timeline. CapCut and every other editor import this directly, so
    the words land in the right place before she restyles them."""
    entries, n = [], 0
    for shot, (start, end) in zip(shots, offsets):
        if not shot.vo:
            continue
        n += 1
        entries.append(f"{n}\n{tc(start)} --> {tc(end)}\n{shot.vo.strip()}\n")
    dest.write_text("\n".join(entries))
    return n


def write_sheet(edl: dict, shots: list[Shot], offsets, dest: Path) -> None:
    lines = [
        f"# {edl.get('title', 'untitled')} — edit sheet",
        "",
        f"Runtime: **{offsets[-1][1]:.1f}s**" if offsets else "Runtime: —",
        "",
        "| # | At | Len | Beat | On screen | VO |",
        "|---|---|---|---|---|---|",
    ]
    for shot, (start, end) in zip(shots, offsets):
        hold = " **(one take — do not cut inside)**" if shot.hold else ""
        lines.append(
            f"| {shot.index:02d} | {start:.1f}s | {end - start:.1f}s "
            f"| {shot.label}{hold} | {shot.text or '—'} | {shot.vo or '—'} |"
        )
    caption = edl.get("caption")
    if caption:
        lines += ["", "## Caption", "", "```", caption.strip(), "```"]
    stamp = edl.get("stamp")
    if stamp:
        lines += ["", f"**Stamp:** `{stamp}`"]
    lines += [
        "",
        "## In CapCut",
        "",
        "1. Import the `clips/` folder — they land in order, already trimmed.",
        "2. Import `captions.srt` for the VO text, then restyle to taste.",
        "3. Add music, the stamp, and the text cards listed above.",
        "4. Watch `roughcut.mp4` first if you want to check the story holds.",
        "",
    ]
    dest.write_text("\n".join(lines))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("edl", type=Path, help="EDL JSON (see tools/edl.example.json)")
    ap.add_argument("--raw", type=Path, default=Path("raw"), help="folder of camera clips")
    ap.add_argument("--out", type=Path, default=Path("out"), help="output folder")
    ap.add_argument("--sheet-only", action="store_true",
                    help="write the edit sheet without rendering video")
    args = ap.parse_args()

    edl = json.loads(args.edl.read_text())
    width, height = edl.get("size", [1080, 1920])
    fps = edl.get("fps", 30)
    try:
        shots = [Shot(i, s) for i, s in enumerate(edl["shots"], start=1)]
    except (ValueError, KeyError) as err:
        # A hand-edited EDL is the likely source of this, so say what is wrong
        # rather than showing a traceback.
        sys.exit(f"Bad EDL: {err}")

    args.out.mkdir(parents=True, exist_ok=True)

    if args.sheet_only:
        # No render, so durations come from the EDL. A shot with no `out` is
        # unknown until it is cut; call it 0 rather than guessing.
        offsets, clock = [], 0.0
        for shot in shots:
            length = shot.duration or 0.0
            offsets.append((clock, clock + length))
            clock += length
        write_sheet(edl, shots, offsets, args.out / "edit-sheet.md")
        print(f"Wrote {args.out / 'edit-sheet.md'} ({len(shots)} shots, no render)")
        return

    ff = ffmpeg_bin()
    clips_dir = args.out / "clips"
    clips_dir.mkdir(exist_ok=True)

    rendered, offsets, clock = [], [], 0.0
    for shot in shots:
        path = cut_shot(ff, shot, args.raw, clips_dir, width, height, fps)
        length = probe_duration(ff, path)
        rendered.append(path)
        offsets.append((clock, clock + length))
        clock += length
        print(f"  {shot.filename}  {length:5.2f}s  {shot.label}")

    concat(ff, rendered, args.out / "roughcut.mp4")
    captions = write_srt(shots, offsets, args.out / "captions.srt")
    write_sheet(edl, shots, offsets, args.out / "edit-sheet.md")

    print(f"\n{len(rendered)} clips, {clock:.1f}s, {captions} captions")
    print(f"  {clips_dir}/          -> import this folder into CapCut")
    print(f"  {args.out}/roughcut.mp4   -> watch once to check the story")
    print(f"  {args.out}/captions.srt   -> import for VO text")
    print(f"  {args.out}/edit-sheet.md  -> text cards, caption, stamp")


if __name__ == "__main__":
    main()
