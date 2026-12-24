#!/usr/bin/env python3
"""Replace blog.json with all listed Gamma Files versions from Modrinth."""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


PROJECT_ID = "3eWgG9dv"
VERSIONS_URL = f"https://api.modrinth.com/v2/project/{PROJECT_ID}/version"
BLOG_PATH = Path(__file__).resolve().parents[1] / "blog.json"


def fetch_versions():
    request = Request(
        VERSIONS_URL,
        headers={"User-Agent": "gamma-files-site/1.0 (blog version sync)"},
    )
    with urlopen(request, timeout=30) as response:
        versions = json.loads(response.read().decode("utf-8"))
    if not isinstance(versions, list):
        raise ValueError("Modrinth returned an unexpected versions response.")

    listed = [
        version
        for version in versions
        if isinstance(version, dict) and version.get("status") == "listed"
    ]
    if not listed:
        raise ValueError("Modrinth returned no listed versions; blog.json was not changed.")
    return listed


def make_post(version):
    version_id = version.get("id")
    version_number = version.get("version_number")
    published = version.get("date_published")
    if not version_id or not version_number or not published:
        raise ValueError("A listed Modrinth version is missing its ID, version number, or date.")

    date = datetime.fromisoformat(published.replace("Z", "+00:00"))
    if date.tzinfo is None:
        date = date.replace(tzinfo=timezone.utc)

    metadata = [f"Version: {version_number}"]
    for label, key in (
        ("Minecraft", "game_versions"),
        ("Loader", "loaders"),
    ):
        values = version.get(key) or []
        if values:
            metadata.append(f"{label}: {', '.join(values)}")
    version_type = version.get("version_type")
    if version_type:
        metadata.append(f"Release type: {version_type}")

    changelog = (version.get("changelog") or "").strip()
    metadata.append("Changelog:")
    metadata.append(changelog or "No changelog provided.")
    return {
        "id": f"modrinth-{version_id}",
        "title": version.get("name") or f"Gamma Files {version_number}",
        "date": date.astimezone(timezone.utc).date().isoformat(),
        "body": "\n".join(metadata),
    }


def main():
    try:
        versions = fetch_versions()
        versions.sort(key=lambda version: version.get("date_published", ""), reverse=True)
        posts = [make_post(version) for version in versions]

        BLOG_PATH.write_text(
            json.dumps(posts, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"Replaced blog.json with {len(posts)} listed Modrinth versions.")
        return 0
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as error:
        print(f"Could not sync Modrinth versions: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
