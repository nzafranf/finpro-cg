"""Print one line per new message in the team discussions (see discussions/README.md).

Watches two places on GitHub: files under discussions/ on every pushed branch, and issue comments.
Only says where a new message is; read it with `git show <branch>:<path>` or on GitHub.
Seen messages are remembered in .git/discussion_seen.json, so a restart misses nothing.

    python -u tools/discussion_watch.py            # check every 45 s until stopped
    python tools/discussion_watch.py --once        # check once and exit
    python tools/discussion_watch.py --mark-seen   # treat everything so far as read (also after posting)

Issue comments need the GitHub CLI (`gh auth login`); without it only files are watched.
"""
import json
import pathlib
import shutil
import subprocess
import sys
import time

INTERVAL_S = 45
ROOT = pathlib.Path(__file__).resolve().parents[1]


def run(*cmd):
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=60)
    if r.returncode:
        raise RuntimeError(f"{' '.join(cmd[:3])}: {r.stderr.strip()[:200]}")
    return r.stdout


def messages():
    """{unique id: description} of every message currently on GitHub."""
    found = {}
    run("git", "fetch", "-q", "--prune", "origin")
    for ref in run("git", "for-each-ref", "--format=%(refname)", "refs/remotes/origin").split():
        if ref.endswith("/HEAD"):
            continue
        for line in run("git", "ls-tree", "-r", ref, "--", "discussions/").splitlines():
            info, path = line.split("\t", 1)
            # same content on several branches counts once
            found.setdefault(f"{path}@{info.split()[2]}", f"file {path} on {ref.removeprefix('refs/remotes/')}")
    if shutil.which("gh"):
        out = run("gh", "api", "--paginate", "repos/{owner}/{repo}/issues/comments?per_page=100",
                  "--jq", r'.[] | "\(.id)@\(.updated_at)\t\(.user.login)\t\(.html_url)"')
        for line in out.splitlines():
            key, user, url = line.split("\t")
            found[f"comment {key}"] = f"comment by {user}: {url}"
    return found


def main():
    state = pathlib.Path(run("git", "rev-parse", "--absolute-git-dir").strip()) / "discussion_seen.json"
    failures = 0
    while True:
        try:
            seen = set(json.loads(state.read_text())) if state.exists() else set()
            now = messages()
            if "--mark-seen" not in sys.argv:
                for key in now.keys() - seen:
                    print("NEW", now[key], flush=True)
            state.write_text(json.dumps(sorted(seen | now.keys())))
            if failures >= 5:
                print("RECOVERED: watching again", flush=True)
            failures = 0
        except Exception as e:  # network hiccups: keep going, report only if they persist
            failures += 1
            if failures == 5 or "--once" in sys.argv or "--mark-seen" in sys.argv:
                print("WATCH ERROR:", e, flush=True)
        if "--once" in sys.argv or "--mark-seen" in sys.argv:
            sys.exit(1 if failures else 0)
        time.sleep(INTERVAL_S)


if __name__ == "__main__":
    main()
