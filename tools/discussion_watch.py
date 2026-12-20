"""Print one line per new message or pull request change (see discussions/README.md).

Watches files under discussions/ on every pushed branch, issue and pull request comments, reviews,
and open pull requests. A new or updated pull request by someone else is marked REVIEW NOW if you
were asked to review it or it changes a file you are also changing, otherwise REVIEW LATER.
That mark is only a first guess: read the description and decide for yourself.
Only says where a new message is; read it with `git show <branch>:<path>` or on GitHub.
Seen messages are remembered in .git/discussion_seen.json, so a restart misses nothing.

    python -u tools/discussion_watch.py            # check every 45 s until stopped
    python tools/discussion_watch.py --once        # check once and exit
    python tools/discussion_watch.py --mark-seen   # treat everything so far as read (also after posting)

Everything except the files needs the GitHub CLI (`gh auth login`).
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


def pull_requests():
    """{unique id: description} of open pull requests and their reviews."""
    found = {}
    me = run("gh", "api", "user", "--jq", ".login").strip()
    prs = json.loads(run("gh", "pr", "list", "--state", "open", "--limit", "50", "--json",
                         "number,title,url,author,headRefOid,baseRefName,isDraft,reviewRequests,files"))
    own = {f["path"] for pr in prs if pr["author"]["login"] == me for f in pr["files"]}
    for pr in prs:
        for line in run("gh", "api", "--paginate", f"repos/{{owner}}/{{repo}}/pulls/{pr['number']}/reviews",
                        "--jq", r'.[] | "\(.id)\t\(.user.login)\t\(.state)\t\(.html_url)"').splitlines():
            key, user, verdict, url = line.split("\t")
            found[f"review {key}"] = f"review by {user} ({verdict}): {url}"
        author = pr["author"]["login"]
        if author == me:
            continue
        # Also count work on the checked-out branch that has no pull request yet.
        try:
            mine = own | set(run("git", "diff", "--name-only", f"origin/{pr['baseRefName']}...HEAD").splitlines())
        except RuntimeError:
            mine = own
        shared = sorted(f["path"] for f in pr["files"] if f["path"] in mine)
        if any(r.get("login") == me for r in pr["reviewRequests"]):
            mark = "REVIEW NOW, you were asked"
        elif shared and not pr["isDraft"]:
            mark = "REVIEW NOW, also changes " + ", ".join(shared[:3]) + (" and more" if len(shared) > 3 else "")
        else:
            mark = "REVIEW LATER" + (", draft" if pr["isDraft"] else "")
        found[f"pr {pr['number']}@{pr['headRefOid']}"] = (
            f"pull request #{pr['number']} by {author} [{mark}]: {pr['title']} {pr['url']}")
        # Being asked later must alert again, even without new commits.
        if "you were asked" in mark:
            found[f"pr {pr['number']} asked {me}"] = found[f"pr {pr['number']}@{pr['headRefOid']}"]
    for line in run("gh", "api", "--paginate", "repos/{owner}/{repo}/pulls/comments?per_page=100",
                    "--jq", r'.[] | "\(.id)@\(.updated_at)\t\(.user.login)\t\(.html_url)"').splitlines():
        key, user, url = line.split("\t")
        found[f"code comment {key}"] = f"code comment by {user}: {url}"
    return found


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
        found.update(pull_requests())
    return found


def main():
    state = pathlib.Path(run("git", "rev-parse", "--absolute-git-dir").strip()) / "discussion_seen.json"
    failures = 0
    while True:
        try:
            seen = set(json.loads(state.read_text())) if state.exists() else set()
            now = messages()
            if "--mark-seen" not in sys.argv:
                for text in sorted({now[key] for key in now.keys() - seen}):
                    print("NEW", text, flush=True)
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
