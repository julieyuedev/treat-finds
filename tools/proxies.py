#!/usr/bin/env python3
"""Shrink a shoot into something reviewable: 480p proxies + a contact sheet.

Solves the one real bottleneck in the loop. A 45-minute Pocket 4 shoot is
several GB of 4K, which is not going up to a chat session. Proxies are ~2% of
that and carry everything needed to choose in/out points. The contact sheet is
for Claude specifically -- a grid of frames at a fixed interval, so a clip can
be read without watching it.

Run this on the shoot's raw folder, upload `proxy/`, and get an EDL back. The
EDL's timecodes refer to the ORIGINAL clips, so the final assemble still runs
against full-resolution footage.

Usage:
  python3 tools/proxies.py ./raw --out ./proxy
  python3 tools/proxies.py ./raw --out ./proxy --interval 2
"""
from __future__ import annotations

import argparse
import math
import subprocess
import sys
from pathlib import Path

# Pocket 4 writes .MP4; the rest are here so a phone clip in the same folder
# does not silently get skipped.
VIDEO_SUFFIXES = {".mp4", ".mov", ".m4v", ".avi", ".mkv"}


def ffmpeg_bin() -> str:
    import shutil
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg
    except ImportError:
        sys.exit("No ffmpeg. Either install it, or: pip install imageio-ffmpeg")
    return imageio_ffmpeg.get_ffmpeg_exe()


def has_drawtext(ff: str) -> bool:
    """The pip-installed static ffmpeg is built without libfreetype, so it has
    no drawtext. A Homebrew/apt ffmpeg does. Probe rather than assume: the
    timecode burn-in is a convenience, and losing it must not fail the run."""
    result = subprocess.run([ff, "-filters"], capture_output=True, text=True)
    return " drawtext " in result.stdout


def duration(ff: str, path: Path) -> float:
    result = subprocess.run([ff, "-i", str(path)], capture_output=True, text=True)
    for line in result.stderr.splitlines():
        if "Duration:" in line:
            stamp = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = stamp.split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    return 0.0


def make_proxy(ff: str, source: Path, dest: Path, timecode: bool) -> None:
    """480p, low bitrate, with burned-in timecode where ffmpeg supports it.

    The timecode lets a frame be named as an in/out point without anyone
    scrubbing a timeline to find it. Without it the proxy still runs in sync
    with the original, so a player's own clock does the same job.
    """
    chain = "scale=-2:480"
    if timecode:
        chain += (",drawtext=text='%{pts\\:hms}':fontsize=28:fontcolor=white"
                  ":box=1:boxcolor=black@0.6:boxborderw=6:x=12:y=12")
    subprocess.run(
        [ff, "-y", "-loglevel", "error", "-i", str(source),
         "-vf", chain,
         "-c:v", "libx264", "-crf", "30", "-preset", "veryfast",
         "-c:a", "aac", "-b:a", "64k", str(dest)],
        check=True,
    )


def make_contact_sheet(ff: str, source: Path, dest: Path,
                       interval: float, length: float) -> None:
    """One frame every `interval` seconds, tiled into a single image.

    The grid is sized to the clip. A fixed tile= pads the unused cells with
    black, which on a short clip means most of the image is empty -- wasted
    upload, and harder to read.
    """
    frames = max(1, math.ceil(length / interval)) if length else 1
    cols = min(5, frames)
    rows = math.ceil(frames / cols)
    subprocess.run(
        [ff, "-y", "-loglevel", "error", "-i", str(source),
         "-vf", f"fps=1/{interval},scale=-2:220,tile={cols}x{rows}",
         "-frames:v", "1", str(dest)],
        check=True,
    )


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("raw", type=Path, help="folder of camera clips")
    ap.add_argument("--out", type=Path, default=Path("proxy"))
    ap.add_argument("--interval", type=float, default=3.0,
                    help="seconds between contact-sheet frames (default 3)")
    args = ap.parse_args()

    ff = ffmpeg_bin()
    timecode = has_drawtext(ff)
    clips = sorted(p for p in args.raw.iterdir() if p.suffix.lower() in VIDEO_SUFFIXES)
    if not clips:
        sys.exit(f"No video files in {args.raw}")

    args.out.mkdir(parents=True, exist_ok=True)
    sheets = args.out / "sheets"
    sheets.mkdir(exist_ok=True)

    log = ["# Shoot log", "", "| Clip | Length | Beat (fill in) |", "|---|---|---|"]
    for clip in clips:
        length = duration(ff, clip)
        make_proxy(ff, clip, args.out / f"{clip.stem}.mp4", timecode)
        make_contact_sheet(ff, clip, sheets / f"{clip.stem}.jpg", args.interval, length)
        log.append(f"| {clip.name} | {length:.1f}s | |")
        print(f"  {clip.name}  {length:5.1f}s")

    (args.out / "shoot-log.md").write_text("\n".join(log) + "\n")

    if not timecode:
        print("\n  note: this ffmpeg has no drawtext, so proxies carry no burned-in\n"
              "  timecode. They stay in sync with the originals, so a player's own\n"
              "  clock still gives usable in/out points.")

    total = sum(f.stat().st_size for f in args.out.rglob("*") if f.is_file())
    print(f"\n{len(clips)} clips -> {args.out}/  ({total / 1e6:.0f} MB)")
    print("Upload that folder. Proxy timecodes match the originals, so the EDL")
    print("that comes back assembles against full-resolution footage.")


if __name__ == "__main__":
    main()
