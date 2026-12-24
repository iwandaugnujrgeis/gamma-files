#!/usr/bin/env python3
"""Import a Modrinth modpack version into the website's blog.json."""

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


PROJECT_SLUG = "gamma-files"
VERSIONS_URL = f"https://api.modrinth.com/v2/project/{PROJECT_SLUG}/version"
BLOG_PATH = Path(__file__).resolve().parents[1] / "blog.json"


def parse_version(value):
    parsed = urlparse(value)
    if parsed.scheme or parsed.netloc:
        if parsed.hostname != "modrinth.com":
            raise ValueError("URL must be a version page on modrinth.com.")
        parts = parsed.path.rstrip("/").split("/")
        if (
            len(parts) < 5
            or parts[-4:-2] != ["modpack", PROJECT_SLUG]
            or parts[-2] != "version"
        ):
            raise ValueError("URL must point to a Gamma Files version page on Modrinth.")
        return parts[-1]
    return value


def fetch_versions():
    request = Request(
        VERSIONS_URL,
        headers={"User-Agent": "gamma-files-site/1.0 (blog version importer)"},
    )
    with urlopen(request, timeout=30) as response:
        versions = json.loads(response.read().decode("utf-8"))
    if not isinstance(versions, list):
        raise ValueError("Modrinth returned an unexpected versions response.")
    return versions


def select_version(versions, requested):
    if requested == "latest":
        listed = [version for version in versions if version.get("status") == "listed"]
        if not listed:
            raise ValueError("Modrinth returned no listed versions.")
        return max(listed, key=lambda version: version.get("date_published", ""))

    version_number = parse_version(requested)
    for version in versions:
        if version.get("version_number") == version_number:
            return version
    raise ValueError(f"Modrinth version {version_number!r} was not found.")


def make_post(version):
    version_number = version.get("version_number")
    published = version.get("date_published")
    changelog = version.get("changelog") or ""
    if not version_number or not published or not changelog.strip():
        raise ValueError("The selected Modrinth version is missing its version, date, or changelog.")

    date = datetime.fromisoformat(published.replace("Z", "+00:00"))
    if date.tzinfo is None:
        date = date.replace(tzinfo=timezone.utc)

    metadata = []
    game_versions = version.get("game_versions") or []
    loaders = version.get("loaders") or []
    if game_versions:
        metadata.append(f"Minecraft: {', '.join(game_versions)}")
    if loaders:
        metadata.append(f"Loader: {', '.join(loaders)}")

    body = "\n".join(metadata)
    if body:
        body += "\n\n"
    body += changelog.strip()

    post_id = "modrinth-" + re.sub(r"[^a-z0-9]+", "-", version_number.lower()).strip("-")
    return {
        "id": post_id,
        "title": version.get("name") or f"Gamma Files {version_number}",
        "date": date.astimezone(timezone.utc).date().isoformat(),
        "body": body,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("version", nargs="?", help="Modrinth version number or version-page URL")
    source.add_argument("--latest", action="store_true", help="Import the latest listed version")
    parser.add_argument("--dry-run", action="store_true", help="Preview the post without changing blog.json")
    args = parser.parse_args()

    try:
        versions = fetch_versions()
        version = select_version(versions, "latest" if args.latest else args.version)
        post = make_post(version)

        if args.dry_run:
            print(json.dumps(post, ensure_ascii=False, indent=2))
            return 0

        with BLOG_PATH.open(encoding="utf-8") as blog_file:
            posts = json.load(blog_file)
        if not isinstance(posts, list):
            raise ValueError("blog.json must contain a JSON array.")
        if any(not isinstance(existing, dict) for existing in posts):
            raise ValueError("Every entry in blog.json must be a JSON object.")
        if any(existing.get("id") == post["id"] for existing in posts):
            print(f"Blog entry for {version['version_number']} already exists; no changes made.")
            return 0

        posts.insert(0, post)
        with BLOG_PATH.open("w", encoding="utf-8") as blog_file:
            json.dump(posts, blog_file, ensure_ascii=False, indent=2)
            blog_file.write("\n")
        print(f"Added {post['title']} to blog.json.")
        return 0
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as error:
        print(f"Could not import Modrinth version: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
