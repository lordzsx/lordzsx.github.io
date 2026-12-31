#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Zord News — fully automated anime & manga news pipeline.

What it does
------------
1. Pulls the newest items from four public RSS feeds
   (Anime News Network, MyAnimeList, Crunchyroll News, Anime Corner).
2. Removes anything whose URL already exists in ``data/news.json``.
3. Sends the remaining raw items + the last 25 published Arabic headlines to
   an LLM and asks it to:
     * merge items from different sources that describe the same event,
     * drop items whose topic is already covered,
     * rewrite/translate the rest into professional Arabic,
     * classify each one as  أنمي | مانغا | أفلام | ألعاب.
4. Keeps a deep archive and writes ``data/news.json`` (the page renders it in
   an infinite feed, so old articles are never discarded for space).

AI providers (automatic fallback)
---------------------------------
1. Groq   — openai/gpt-oss-20b         (env: GROQ_API_KEY)
2. Gemini — gemini-3.8-flash           (env: GEMINI_API_KEY)
   Gemini retries configured fallback models if a model is unavailable or
   returns malformed output. Override the first choice with GEMINI_MODEL.

Usage
-----
    python .github/scripts/update_news.py
    python .github/scripts/update_news.py --dry-run
    python .github/scripts/update_news.py --max-per-source 3 --verbose
"""

from __future__ import annotations

import argparse
import html as html_lib
import io
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import feedparser
import requests

# --------------------------------------------------------------------------- #
# Configuration
# --------------------------------------------------------------------------- #

ROOT = Path(__file__).resolve().parents[2]
DATA_FILE = ROOT / "data" / "news.json"

MAX_ARTICLES = 10000       # keep a deep archive; the UI reads it in small pages
DEFAULT_PER_SOURCE = 15    # newest items to read from each feed
HISTORY_TITLES = 25        # how many published headlines the AI sees
REQUEST_TIMEOUT = 30       # seconds, per HTTP request
AI_BATCH = 6               # articles per request: an answer about more gets cut off
AI_SECONDS = 5 * 60        # no new request after this; the rest waits for the next run
AI_TIMEOUT = 60            # seconds, per AI request
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-20b").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash").strip()
GEMINI_FALLBACK_MODELS = ("gemini-3.6-flash", "gemini-3.5-flash-lite")

SAUDI_TZ = timezone(timedelta(hours=3))
CATEGORIES = ("أنمي", "مانغا", "أفلام", "ألعاب")

SOURCES = (
    {
        "id": "ann",
        "name": "Anime News Network",
        "url": "https://www.animenewsnetwork.com/all/rss.xml",
    },
    {
        "id": "mal",
        "name": "MyAnimeList",
        "url": "https://myanimelist.net/rss/news.xml",
    },
    {
        "id": "cr",
        "name": "Crunchyroll News",
        "url": "https://cr-news-api-service.prd.crunchyrollsvc.com/v1/en-US/rss",
    },
    {
        "id": "ac",
        "name": "Anime Corner",
        "url": "https://animecorner.me/feed/",
    },
    {
        "id": "ousa",
        "name": "Otaku USA",
        "url": "https://otakuusamagazine.com/feed/",
    },
    {
        "id": "ah",
        "name": "Anime Herald",
        "url": "https://www.animeherald.com/feed/",
    },
    {
        "id": "crn",
        "name": "Crunchyroll News (RSS)",
        "url": "https://www.crunchyroll.com/news/rss",
    },
)

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ZordNewsBot/1.0"
)

SYSTEM_PROMPT = """أنت محرر أخبار محترف لموقع عربي متخصص في الأنمي والمانغا.
مهمتك تحويل قائمة أخبار إنجليزية خام إلى أخبار عربية جاهزة للنشر، وفق القواعد التالية بدقة:

1) الدمج: إذا تحدّث خبران أو أكثر (من مصادر مختلفة أو نفس المصدر) عن نفس الحدث تحديداً
   (نفس العمل/الإعلان/الخبر)، فادمجهما في خبر واحد فقط، واختر primary_id للخبر الأكثر
   تفصيلاً أو الذي يملك صورة. لا تدمج أخباراً تتشابه فقط في الموضوع العام.
2) الاستبعاد: احذف أي خبر جديد يطابق موضوعه أحد العناوين الموجودة في published_titles.
3) الترجمة: أعد صياغة كل خبر بالعربية الفصحى بأسلوب صحفي جذاب لمحبي الأنمي.
   - headline: عنوان مختصر من 5 إلى 12 كلمة، دقيق وغير مضلّل.
   - summary: ملخص من جملتين إلى ثلاث جمل (30-70 كلمة) يشرح الخبر ومعلوماته المهمة.
4) التصنيف: اختر category واحدة فقط من: "أنمي" أو "مانغا" أو "أفلام" أو "ألعاب".
   (أنمي = مسلسلات/مواسم/استوديوهات، مانغا = مانغا/مانهوا/فصول،
    أفلام = أفلام سينمائية، ألعاب = ألعاب فيديو أو موبايل).
5) work_title: إن كان الخبر عن عمل أنمي/مانغا/مانهوا محدد فاكتب اسمه الرسمي بالروماجي أو الإنجليزي فقط (بحروف لاتينية، لا كورية ولا يابانية ولا صينية)، وإلا اتركه فارغاً. work_type: "anime" أو "manga" أو فارغ.
6) headline_en و summary_en: ترجمة إنجليزية طبيعية لنفس العنوان والملخص، بنفس المعنى تماماً.
7) official_url: إن كان في حقل links رابط الموقع الرسمي للعبة أو العمل أو الفيلم، فأعد الرابط كما هو حرفياً. لا تخترع رابطاً ولا تستخدم رابط الخبر نفسه. إن لم يوجد اتركه فارغاً.
8) trailer_url: إن ذُكر في الخبر رابط يوتيوب لعرض دعائي/تريلر، فأعد الرابط كما هو. وإلا اتركه فارغاً.
9) لا تختلق معلومات أو أرقاماً أو تواريخ غير موجودة في النص الأصلي.
10) رتّب النتائج من الأحدث إلى الأقدم حسب published_at.
11) إذا لم يتبقَّ أي خبر صالح، أعد: {"articles": []}

أعد JSON صالحاً فقط بهذا الشكل، دون أي شرح أو علامات code fence:
{"articles":[{"primary_id":"ann-0","headline":"العنوان بالعربية","summary":"الملخص بالعربية.","headline_en":"English headline","summary_en":"English summary.","category":"أنمي","work_title":"Sousou no Frieren","work_type":"anime","official_url":"","trailer_url":""}]}
"""

AI_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "articles": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "primary_id": {"type": "STRING"},
                    "headline": {"type": "STRING"},
                    "summary": {"type": "STRING"},
                    "category": {"type": "STRING", "enum": list(CATEGORIES)},
                    "headline_en": {"type": "STRING"},
                    "summary_en": {"type": "STRING"},
                    "work_title": {"type": "STRING"},
                    "work_type": {"type": "STRING"},
                    "official_url": {"type": "STRING"},
                    "trailer_url": {"type": "STRING"},
                },
                "required": ["primary_id", "headline", "summary", "category"],
            },
        },
    },
    "required": ["articles"],
}


# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #

def log(message: str) -> None:
    print(message, flush=True)


def clean_text(value: Any) -> str:
    """Strip HTML tags/entities and collapse whitespace."""
    if not value:
        return ""
    text = html_lib.unescape(str(value))
    text = re.sub(r"<script\b[^>]*>.*?</script>", " ", text, flags=re.I | re.S)
    text = re.sub(r"<style\b[^>]*>.*?</style>", " ", text, flags=re.I | re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def entry_html(entry: Any) -> str:
    """Concatenate every textual field that may contain the article body."""
    parts = [entry.get("summary", "") or ""]
    for block in entry.get("content", []) or []:
        parts.append(block.get("value", "") or "")
    return " ".join(parts)


SOCIAL_HOSTS = (
    "twitter.com", "x.com", "facebook.com", "instagram.com", "tiktok.com",
    "reddit.com", "discord.gg", "youtube.com/@", "youtu.be/", "pinterest.",
)


def page_links(raw_html: str, source_url: str) -> list[dict[str, str]]:
    """Links found in the article body, used to pick an official game/work site."""
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    source_host = urlparse(source_url).netloc.lower()
    for match in re.finditer(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', raw_html or "", re.I | re.S):
        href = html_lib.unescape(match.group(1)).strip()
        label = clean_text(match.group(2))[:90]
        if not href.startswith("http") or href in seen:
            continue
        host = urlparse(href).netloc.lower()
        if not host or host == source_host or any(s in href.lower() for s in SOCIAL_HOSTS):
            continue
        seen.add(href)
        out.append({"url": href, "label": label})
        if len(out) >= 8:
            break
    return out


def youtube_links(raw_html: str) -> str:
    match = re.search(r'https?://(?:www\.)?(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)[\w-]{11}', raw_html or "", re.I)
    return match.group(0) if match else ""


def extract_image(entry: Any) -> str:
    """Find a thumbnail in media_thumbnail / media_content / enclosure / <img>."""
    for key in ("media_thumbnail", "media_content"):
        for media in entry.get(key, []) or []:
            url = media.get("url") if isinstance(media, dict) else None
            if url:
                return str(url).strip()

    for link in entry.get("links", []) or []:
        if link.get("rel") == "enclosure" and str(link.get("type", "")).startswith("image"):
            href = link.get("href")
            if href:
                return str(href).strip()

    for key in ("summary", "description"):
        match = re.search(
            r"<img[^>]+src=[\"']([^\"']+)[\"']", entry.get(key, "") or "", flags=re.I
        )
        if match:
            return html_lib.unescape(match.group(1)).strip()

    for block in entry.get("content", []) or []:
        match = re.search(
            r"<img[^>]+src=[\"']([^\"']+)[\"']", block.get("value", "") or "", flags=re.I
        )
        if match:
            return html_lib.unescape(match.group(1)).strip()

    return ""


def entry_date(entry: Any) -> str:
    """Original publication date as ISO-8601 (UTC); falls back to now."""
    parsed = entry.get("published_parsed") or entry.get("updated_parsed")
    if parsed:
        try:
            return datetime(*parsed[:6], tzinfo=timezone.utc).replace(
                microsecond=0
            ).isoformat()
        except (TypeError, ValueError):
            pass
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def entry_time(value: str) -> float:
    """Seconds for sorting: feeds use different time zones, so the text does not sort."""
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except (AttributeError, ValueError):
        return 0.0


def url_key(url: str) -> str:
    """Normalised URL used for de-duplication (ignores query/fragment/slash)."""
    value = (url or "").strip().split("#", 1)[0]
    value = value.split("?", 1)[0]
    return value.rstrip("/").lower()


def saudi_now_iso() -> str:
    return datetime.now(SAUDI_TZ).replace(microsecond=0).isoformat()


# --------------------------------------------------------------------------- #
# RSS fetching
# --------------------------------------------------------------------------- #

def fetch_source(source: dict[str, str], limit: int) -> tuple[list[dict[str, str]], bool]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "Accept-Language": "en-US,en;q=0.8",
    }
    try:
        response = requests.get(source["url"], headers=headers, timeout=REQUEST_TIMEOUT)
        response.raise_for_status()
    except requests.RequestException as exc:
        log(f"[warn] {source['name']}: request failed ({exc})")
        return [], False

    feed = feedparser.parse(response.content)
    if not feed.entries:
        if getattr(feed, "bozo", False):
            log(f"[warn] {source['name']}: invalid feed ({feed.bozo_exception})")
            return [], False
        log(f"[ok] {source['name']}: feed checked, no entries")
        return [], True

    items: list[dict[str, str]] = []
    for index, entry in enumerate(feed.entries[:limit]):
        link = (entry.get("link") or "").strip()
        title = clean_text(entry.get("title"))
        if not link or not title:
            continue
        items.append(
            {
                "id": f"{source['id']}-{index}",
                "source_name": source["name"],
                "title": title,
                "summary": clean_text(entry_html(entry))[:600],
                "source_url": link,
                "image_url": extract_image(entry),
                "published_at": entry_date(entry),
                "links": page_links(entry_html(entry), link),
                "trailer_url": youtube_links(entry_html(entry)),
            }
        )

    log(f"[ok] {source['name']}: {len(items)} item(s)")
    return items, True


# --------------------------------------------------------------------------- #
# data/news.json
# --------------------------------------------------------------------------- #

def load_existing() -> dict[str, Any]:
    if not DATA_FILE.exists():
        return {"last_updated": None, "last_checked": None, "articles": []}
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        log(f"[warn] could not read {DATA_FILE}: {exc}")
        return {"last_updated": None, "last_checked": None, "articles": []}
    if not isinstance(data, dict):
        return {"last_updated": None, "last_checked": None, "articles": []}
    if not isinstance(data.get("articles"), list):
        data["articles"] = []
    return data


def write_data(
    articles: list[dict[str, Any]],
    dry_run: bool = False,
    last_updated: str | None = None,
) -> None:
    payload = {
        "last_updated": last_updated or saudi_now_iso(),
        "last_checked": saudi_now_iso(),
        "articles": articles,
    }
    if dry_run:
        log("[dry-run] would write:\n" + json.dumps(payload, ensure_ascii=False, indent=2))
        return

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    temp_file = DATA_FILE.with_name(DATA_FILE.name + ".tmp")
    temp_file.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    os.replace(temp_file, DATA_FILE)
    log(f"[ok] wrote {len(articles)} article(s) to {DATA_FILE}")


# --------------------------------------------------------------------------- #
# AI providers
# --------------------------------------------------------------------------- #

def build_user_prompt(items: list[dict[str, str]], published_titles: list[str]) -> str:
    payload = {
        "published_titles": published_titles,
        "new_items": [
            {
                "id": item["id"],
                "source": item["source_name"],
                "title": item["title"],
                "summary": item["summary"][:350],
                "has_image": bool(item["image_url"]),
                "published_at": item["published_at"],
                "links": item.get("links", [])[:6],
            }
            for item in items
        ],
    }
    return (
        "INPUT_JSON (published_titles = عناوين منشورة مسبقاً، new_items = أخبار جديدة خام):\n"
        + json.dumps(payload, ensure_ascii=False)
        + "\n\nأعد الآن JSON فقط."
    )


def call_groq(system_prompt: str, user_prompt: str) -> str:
    api_key = (os.environ.get("GROQ_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not set")

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    try:
        from groq import Groq  # type: ignore

        client = Groq(api_key=api_key, timeout=float(AI_TIMEOUT), max_retries=1)
        completion = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=messages,
            temperature=0.2,
            max_tokens=4096,
            reasoning_effort="low",  # thinking counts against max_tokens
            response_format={"type": "json_object"},
        )
        content = completion.choices[0].message.content
        if not content:
            raise RuntimeError("Groq returned an empty response")
        return str(content)
    except ImportError:
        log("[warn] groq package is missing, calling the REST API instead")
        return call_groq_http(api_key, messages)


def call_groq_http(api_key: str, messages: list[dict[str, str]]) -> str:
    response = requests.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": GROQ_MODEL,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": 4096,
            "reasoning_effort": "low",
            "response_format": {"type": "json_object"},
        },
        timeout=AI_TIMEOUT,
    )
    response.raise_for_status()
    data = response.json()
    content = data["choices"][0]["message"]["content"]
    if not content:
        raise RuntimeError("Groq returned an empty response")
    return str(content)


def gemini_models() -> list[str]:
    """Requested model first (env override allowed), then the fallback chain."""
    preferred = (os.environ.get("GEMINI_MODEL") or GEMINI_MODEL).strip() or GEMINI_MODEL
    models = [preferred]
    for candidate in GEMINI_FALLBACK_MODELS:
        if candidate not in models:
            models.append(candidate)
    return models


def call_gemini(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set")

    body: dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "responseSchema": AI_RESPONSE_SCHEMA,
            "maxOutputTokens": 8192,
        },
    }

    last_error: Exception | None = None
    for model in gemini_models():
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent"
        )
        try:
            response = requests.post(
                url,
                params={"key": api_key},
                json=body,
                headers={"Content-Type": "application/json"},
                timeout=AI_TIMEOUT,
            )

            if response.status_code in (400, 404, 429) or response.status_code >= 500:
                last_error = RuntimeError(
                    f"Gemini model {model} failed (HTTP {response.status_code})"
                )
                log(f"[warn] {last_error} — trying the next model")
                continue

            if response.status_code >= 400:
                raise RuntimeError(
                    f"Gemini HTTP {response.status_code}: {response.text[:400]}"
                )

            data = response.json()
            candidates = data.get("candidates") or []
            if not candidates:
                last_error = RuntimeError("Gemini returned no candidates")
                log(f"[warn] {last_error} — trying the next model")
                continue
            parts = (candidates[0].get("content") or {}).get("parts") or []
            text = "".join(
                part.get("text", "") for part in parts if isinstance(part, dict)
            )
            if not text.strip():
                last_error = RuntimeError("Gemini returned an empty response")
                log(f"[warn] {last_error} — trying the next model")
                continue

            try:
                result = parse_ai_json(text)
            except ValueError as exc:
                last_error = exc
                log(
                    f"[warn] Gemini model {model} returned invalid output: "
                    f"{exc} — trying the next model"
                )
                continue

            log(f"[ok] Gemini returned structured JSON with {model}")
            return result
        except requests.RequestException as exc:
            last_error = exc
            log(f"[warn] Gemini model {model} failed: {exc} — trying the next model")

    raise RuntimeError(f"Every Gemini model failed (last error: {last_error})")


def parse_ai_json(raw: str) -> dict[str, Any]:
    """Parse the first JSON object found in an LLM answer."""
    text = (raw or "").strip()
    text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
    text = re.sub(r"\s*```$", "", text).strip()

    def validate(payload: Any) -> dict[str, Any]:
        if not isinstance(payload, dict) or not isinstance(
            payload.get("articles"), list
        ):
            raise ValueError("AI response must contain an 'articles' array")
        return payload

    try:
        return validate(json.loads(text))
    except json.JSONDecodeError:
        pass

    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end > start:
        return validate(json.loads(text[start : end + 1]))
    raise ValueError("AI response did not contain a JSON object")


def run_ai(items: list[dict[str, str]], titles: list[str]) -> dict[str, Any]:
    user_prompt = build_user_prompt(items, titles)
    groq_error = None

    if (os.environ.get("GROQ_API_KEY") or "").strip():
        try:
            log(f"[ai] Groq ({GROQ_MODEL}) ...")
            return parse_ai_json(call_groq(SYSTEM_PROMPT, user_prompt))
        except Exception as exc:  # noqa: BLE001 - broad on purpose (rate limits, JSON, network)
            groq_error = exc
            log(f"[warn] Groq failed: {exc}")
    else:
        log("[warn] GROQ_API_KEY is missing, skipping Groq")

    if (os.environ.get("GEMINI_API_KEY") or "").strip():
        try:
            log(f"[ai] Gemini fallback ({GEMINI_MODEL}) ...")
            return call_gemini(SYSTEM_PROMPT, user_prompt)
        except Exception as exc:  # noqa: BLE001
            log(f"[error] Gemini failed: {exc}")
            raise RuntimeError(
                f"All AI providers failed (Groq: {groq_error}; Gemini: {exc})"
            ) from exc

    raise RuntimeError(f"All AI providers failed (Groq: {groq_error}; Gemini: not configured)")


def run_ai_in_batches(items: list[dict[str, str]], titles: list[str]) -> dict[str, Any]:
    """Newest first, a few at a time: one bad answer loses its batch, not the run."""
    items = sorted(items, key=lambda item: entry_time(item["published_at"]), reverse=True)
    titles = list(titles)
    articles: list[Any] = []
    failures = 0
    started = time.monotonic()
    starts = range(0, len(items), AI_BATCH)
    for number, start in enumerate(starts, 1):
        if time.monotonic() - started > AI_SECONDS:
            log(f"[info] out of time, {len(items) - start} item(s) wait for the next run")
            break
        try:
            found = run_ai(items[start:start + AI_BATCH], titles)["articles"]
        except Exception as exc:  # noqa: BLE001 - the other batches may still work
            failures += 1
            log(f"[warn] batch {number}/{len(starts)} failed: {exc}")
            if failures >= 2 and not articles:
                raise  # the providers are down, not the batch
            continue
        log(f"[ai] batch {number}/{len(starts)}: {len(found)} article(s)")
        articles.extend(found)
        # The next batch must not tell the same story again.
        titles = [str(a.get("headline") or "") for a in found if isinstance(a, dict)] + titles
    if failures and not articles:
        raise RuntimeError("no batch gave an answer")
    return {"articles": articles}


# --------------------------------------------------------------------------- #
# AI output → final articles
# --------------------------------------------------------------------------- #

YOUTUBE_RE = re.compile(
    r"(?:youtu\.be/|youtube(?:-nocookie)?\.com/(?:watch\?v=|embed/|shorts/))([\w-]{11})",
    re.I,
)


def youtube_id(value: str) -> str:
    match = YOUTUBE_RE.search(str(value or ""))
    return match.group(1) if match else ""


def translate_en(text: str) -> str:
    """Cheap English fallback when the editor model omitted the English fields."""
    if not text:
        return ""
    if not re.search(r"[\u0600-\u06FF]", text):
        return text
    for host in ("https://clients5.google.com/translate_a/single", "https://translate.google.com/translate_a/single"):
        try:
            response = requests.get(
                host,
                params={"client": "wt", "sl": "ar", "tl": "en", "dt": "t", "q": text[:4500]},
                headers={"User-Agent": USER_AGENT},
                timeout=20,
            )
            if not response.ok:
                continue
            data = response.json()
            return "".join(seg[0] for seg in data[0] if seg and seg[0]).strip()
        except Exception:  # noqa: BLE001
            continue
    return ""


def normalize_articles(
    ai_payload: dict[str, Any],
    raw_by_id: dict[str, dict[str, str]],
    blocked_urls: set[str],
) -> list[dict[str, str]]:
    ai_articles = ai_payload.get("articles")
    if not isinstance(ai_articles, list):
        raise ValueError("AI JSON is missing the 'articles' array")

    result: list[dict[str, str]] = []
    used_urls = set(blocked_urls)

    for item in ai_articles:
        if not isinstance(item, dict):
            continue

        primary = raw_by_id.get(str(item.get("primary_id", "")).strip())
        if not primary:
            log(f"[skip] unknown primary_id: {item.get('primary_id')!r}")
            continue

        key = url_key(primary["source_url"])
        if not key or key in used_urls:
            continue

        headline = clean_text(item.get("headline"))
        summary = clean_text(item.get("summary"))
        if len(headline) < 8 or len(summary) < 20:
            log(f"[skip] too short: {headline!r}")
            continue

        category = str(item.get("category", "")).strip()
        if category not in CATEGORIES:
            category = "أنمي"

        headline_en = clean_text(item.get("headline_en"))
        summary_en = clean_text(item.get("summary_en"))
        if not headline_en or not summary_en:
            translated = translate_en(f"{headline}\n\nZZZ\n\n{summary}")
            if "\n\nZZZ\n\n" in translated:
                translated_headline, _, translated_summary = translated.partition("\n\nZZZ\n\n")
                headline_en = headline_en or translated_headline.strip()
                summary_en = summary_en or translated_summary.strip()
            elif translated:
                headline_en = headline_en or translated
                summary_en = summary_en or summary

        allowed_links = {str(link.get("url") or "") for link in primary.get("links", [])}
        official = clean_text(item.get("official_url"))
        if official not in allowed_links:
            official = ""
        trailer = youtube_id(clean_text(item.get("trailer_url"))) or youtube_id(primary.get("trailer_url", ""))

        result.append(
            {
                "headline": headline,
                "summary": summary,
                "headline_en": headline_en or headline,
                "summary_en": summary_en or summary,
                "category": category,
                "source_name": primary["source_name"],
                "source_url": primary["source_url"],
                "image_url": primary["image_url"] or "",
                "published_at": primary["published_at"],
                **({"official_url": official} if official else {}),
                **({"trailer": {"id": trailer, "site": "youtube"}} if trailer else {}),
                "_work_title": clean_text(item.get("work_title")),
                "_work_type": str(item.get("work_type") or "").strip().lower(),
            }
        )
        used_urls.add(key)

    return result


def merge_with_history(
    new_articles: list[dict[str, str]], existing: list[dict[str, Any]]
) -> list[dict[str, str]]:
    """New articles first, then the existing ones, de-duplicated and capped."""
    merged: list[dict[str, str]] = []
    seen: set[str] = set()

    for article in list(new_articles) + list(existing):
        if not isinstance(article, dict):
            continue
        url = str(article.get("source_url") or "")
        key = url_key(url)
        if not key or key in seen:
            continue
        seen.add(key)
        merged.append(
            {
                "headline": str(article.get("headline") or ""),
                "summary": str(article.get("summary") or ""),
                "headline_en": str(article.get("headline_en") or article.get("headline") or ""),
                "summary_en": str(article.get("summary_en") or article.get("summary") or ""),
                "category": (
                    article.get("category")
                    if article.get("category") in CATEGORIES
                    else "أنمي"
                ),
                "source_name": str(article.get("source_name") or ""),
                "source_url": url,
                "image_url": str(article.get("image_url") or ""),
                "published_at": str(article.get("published_at") or ""),
                **({"official_url": article["official_url"]} if article.get("official_url") else {}),
                **({"trailer": article["trailer"]} if isinstance(article.get("trailer"), dict) else {}),
                **({"work": article["work"]} if isinstance(article.get("work"), dict) else {}),
                **{k: article[k] for k in ("image_w", "image_h", "checked") if article.get(k)},
            }
        )

    # Every article must come with a picture
    merged = [a for a in merged if a.get("image_url")]
    merged.sort(key=lambda article: str(article.get("published_at") or ""), reverse=True)
    return merged[:MAX_ARTICLES]



# --------------------------------------------------------------------------- #
# Work linking, mandatory images, announcements (AniList)
# --------------------------------------------------------------------------- #

ANILIST = "https://graphql.anilist.co"


def anilist(query: str, variables: dict[str, Any]) -> dict[str, Any] | None:
    try:
        r = requests.post(
            ANILIST,
            json={"query": query, "variables": variables},
            headers={"User-Agent": USER_AGENT},
            timeout=REQUEST_TIMEOUT,
        )
        if r.ok:
            return (r.json() or {}).get("data")
    except Exception as exc:  # noqa: BLE001
        log(f"[warn] anilist: {exc}")
    return None


def norm_title(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(t or "").lower()).strip()


SEASON_WORDS = re.compile(
    r"\b(?:the animation|season|part|cour|final|movie|film|tv|anime|manga|\d+(?:st|nd|rd|th)|ii|iii|iv)\b|\b\d{1,2}$"
)


def main_title(title: str) -> str:
    """The name before its subtitle: "Frieren: Beyond Journey's End" -> "frieren"."""
    return norm_title(re.split(r":| - | – ", str(title or ""), maxsplit=1)[0])


def title_score(wanted: str, name: str) -> int:
    """How surely two titles name the same work: 3 exact, 2 another season, 1 without the subtitle, 0 no.

    A title merely contained in another is not a match: "Lover" is not "Beachside Lover".
    """
    want, have = norm_title(wanted), norm_title(name)
    if not want or not have:
        return 0
    if want == have:
        return 3
    bare = [" ".join(SEASON_WORDS.sub(" ", t).split()) for t in (want, have)]
    if bare[0] and bare[0] == bare[1]:
        return 2
    if len(want) > 3 and want == main_title(name) or len(have) > 3 and have == main_title(wanted):
        return 1
    return 0


def resolve_work(title: str, kind: str) -> dict[str, Any] | None:
    """Find the work on AniList; accept it only when the names really match."""
    if len(title) < 3:
        return None
    types = ["MANGA", "ANIME"] if kind == "manga" else ["ANIME", "MANGA"]
    best, best_score = None, 0
    for t in types:
        data = anilist(
            """query($q:String,$t:MediaType){ Page(perPage:8){ media(search:$q,type:$t,isAdult:false){
              idMal type title{romaji english} synonyms coverImage{extraLarge} trailer{id site thumbnail} } } }""",
            {"q": title, "t": t},
        )
        for m in ((data or {}).get("Page") or {}).get("media") or []:
            if not m.get("idMal"):
                continue
            names = [m["title"].get("romaji"), m["title"].get("english"), *(m.get("synonyms") or [])]
            score = max((title_score(title, n) for n in names if n), default=0)
            if score > best_score:
                best, best_score = m, score
        # The other type only when this one has no work of that name.
        if best_score >= 2:
            break
    if not best:
        return None
    return {
        "malId": str(best["idMal"]),
        "type": best["type"].lower(),
        "title": best["title"].get("english") or best["title"].get("romaji"),
        "cover": (best.get("coverImage") or {}).get("extraLarge") or "",
        "trailer": best.get("trailer") or {},
    }


COMMON_WORDS = {"anime", "manga", "movie", "season", "series", "story", "world", "with", "that", "this", "from", "into"}


def mentions(article: dict[str, Any], names: list[str]) -> bool:
    """True when the article's own words name the work: a whole name, or two of its telling words."""
    text = f" {norm_title(' '.join(str(article.get(k) or '') for k in ('headline_en', 'summary_en', 'headline', 'summary', 'source_url')))} "
    keys = {norm_title(n) for n in names} | {main_title(n) for n in names}
    if any(len(k) > 2 and f" {k} " in text for k in keys):
        return True
    words = set(text.split())
    return any(len({w for w in norm_title(n).split() if len(w) > 3 and w not in COMMON_WORDS} & words) >= 2 for n in names)


def recheck_works(articles: list[dict[str, Any]], batches: int = 8) -> None:
    """Remove links to a wrong work that an earlier, looser match had accepted."""
    for kind in ("anime", "manga"):
        waiting = [
            a for a in articles
            if not a.get("checked") and isinstance(a.get("work"), dict) and a["work"].get("type") == kind
            and a.get("source_name") != "AniList" and str(a["work"].get("malId") or "").isdigit()
        ]
        ids = sorted({int(a["work"]["malId"]) for a in waiting})
        for start in range(0, min(len(ids), batches * 50), 50):
            batch = ids[start:start + 50]
            data = anilist(
                """query($ids:[Int],$t:MediaType){ Page(perPage:50){ media(idMal_in:$ids,type:$t){
                  idMal title{romaji english} synonyms coverImage{extraLarge} } } }""",
                {"ids": batch, "t": kind.upper()},
            )
            media = ((data or {}).get("Page") or {}).get("media") or []
            known = {
                str(m["idMal"]): [n for n in (m["title"].get("romaji"), m["title"].get("english"), *(m.get("synonyms") or [])) if n]
                for m in media
            }
            for a in waiting:
                names = known.get(str(a["work"]["malId"])) if isinstance(a.get("work"), dict) else None
                if not names:
                    continue
                if mentions(a, names):
                    a["checked"] = True
                else:
                    log(f"[fix] not about {a['work'].get('title')!r}: {a.get('headline_en')!r}")
                    del a["work"]


def page_image(url: str) -> str:
    """og:image of the article page (used when the feed gave no picture)."""
    try:
        r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=10)
        if r.ok:
            m = re.search(r'<meta[^>]+(?:property|name)=["\']og:image["\'][^>]+content=["\']([^"\']+)', r.text, re.I) or re.search(
                r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', r.text, re.I
            )
            if m and m.group(1).startswith("http"):
                return html_lib.unescape(m.group(1))
    except Exception:  # noqa: BLE001
        pass
    return ""


def in_parallel(work: Any, items: list[Any], seconds: int) -> None:
    """Run work(item) for each item, eight at a time; items not started in time wait for the next run."""
    end = time.monotonic() + seconds
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda item: work(item) if time.monotonic() < end else None, items))


def is_cover(url: str) -> bool:
    return "anilistcdn/media/" in str(url or "")


def larger_versions(url: str) -> list[str]:
    """Addresses that may hold the same picture uncropped or sharper, best first."""
    out = []
    if "animenewsnetwork.com/thumbnails/" in url:
        out.append(re.sub(r"/thumbnails/[^/]+/", "/images/", url))
        out.append(re.sub(r"/thumbnails/[^/]+/", "/thumbnails/max1200x1200/", url))
    match = re.search(r"/vi/([\w-]{11})/(?:hq|mq|sd)?default\.jpg", url)
    if match:
        out.append(f"https://i.ytimg.com/vi/{match.group(1)}/maxresdefault.jpg")
    return out


def picture_size(url: str) -> tuple[int, int] | None:
    """Width and height of a picture, or None when it does not load."""
    try:
        from PIL import Image  # type: ignore

        r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=10)
        if r.ok:
            with Image.open(io.BytesIO(r.content)) as image:
                return image.size
    except Exception:  # noqa: BLE001
        pass
    return None


def measure(article: dict[str, Any]) -> None:
    """Prefer the whole picture over a cropped thumbnail, and store its shape."""
    url = str(article.get("image_url") or "")
    for candidate in [*larger_versions(url), url]:
        size = picture_size(candidate)
        if size and min(size) >= 120:
            article["image_url"] = candidate
            article["image_w"], article["image_h"] = size
            return


def measure_all(articles: list[dict[str, Any]], limit: int = 400) -> None:
    """Store the shape of every picture, so pages hold its place before it loads."""
    waiting = [a for a in articles if a.get("image_url") and not a.get("image_w")][:limit]
    in_parallel(measure, waiting, 120)
    if waiting:
        log(f"[ok] measured {sum(1 for a in waiting if a.get('image_w'))} of {len(waiting)} picture(s)")


def replace_borrowed_covers(articles: list[dict[str, Any]]) -> None:
    """Give older articles their own photo in place of the cover of the work they are about."""
    def replace(a: dict[str, Any]) -> None:
        photo = page_image(a.get("source_url", ""))
        if photo:
            a["image_url"] = photo

    waiting = [
        a for a in articles
        if a.get("source_name") != "AniList" and is_cover(a.get("image_url", "")) and not a.get("image_w")
    ]
    in_parallel(replace, waiting, 90)
    if waiting:
        log(f"[ok] own photo for {sum(1 for a in waiting if not is_cover(a['image_url']))} of {len(waiting)} article(s)")


def enrich(articles: list[dict[str, Any]], budget: int = 60) -> list[dict[str, Any]]:
    """Attach the in-app work link and guarantee a picture; drop articles without one."""
    out = []
    for a in articles:
        hint = a.pop("_work_title", "")
        kind = a.pop("_work_type", "")
        cover = ""
        if budget > 0 and a.get("category") in ("أنمي", "مانغا") and not isinstance(a.get("work"), dict) and hint:
            budget -= 1
            w = resolve_work(hint, "manga" if a["category"] == "مانغا" else kind)
            if w:
                a["work"] = {k: w[k] for k in ("malId", "type", "title")}
                a["checked"] = True
                trailer = w.get("trailer") or {}
                if not a.get("trailer") and str(trailer.get("site") or "").lower() == "youtube" and trailer.get("id"):
                    a["trailer"] = {"id": trailer["id"], "site": "youtube", "thumbnail": trailer.get("thumbnail", "")}
                cover = w.get("cover") or ""
        if not a.get("image_url") and budget > 0:
            budget -= 1
            a["image_url"] = page_image(a.get("source_url", ""))
        # Last choice: the cover of the work. The article's own photo says more.
        a["image_url"] = a.get("image_url") or cover
        if a.get("image_url"):
            out.append(a)
        else:
            log(f"[skip] no image: {a.get('headline')!r}")
    return out


def build_announcements(blocked: set[str], limit: int = 12) -> list[dict[str, Any]]:
    """New anime / sequels / manga adaptations announced on AniList (not yet released)."""
    q = """query($t:MediaType){ Page(perPage:30){ media(type:$t,status:NOT_YET_RELEASED,sort:ID_DESC,isAdult:false){
      id idMal type format title{romaji english} coverImage{extraLarge} startDate{year month}
      studios(isMain:true){nodes{name}} trailer{id site thumbnail} relations{edges{relationType node{type format title{romaji english}}}} } } }"""
    now = saudi_now_iso()
    out: list[dict[str, Any]] = []
    for t in ("ANIME", "MANGA"):
        data = anilist(q, {"t": t}) or {}
        for m in (data.get("Page") or {}).get("media") or []:
            if not m.get("idMal") or not (m.get("coverImage") or {}).get("extraLarge"):
                continue
            url = f"https://anilist.co/{t.lower()}/{m['id']}"
            if url_key(url) in blocked:
                continue
            title = m["title"].get("english") or m["title"].get("romaji")
            edges = (m.get("relations") or {}).get("edges") or []
            prequel = next((e["node"] for e in edges if e["relationType"] == "PREQUEL"), None)
            source = next((e["node"] for e in edges if e["relationType"] == "ADAPTATION"), None)
            studio = ((m.get("studios") or {}).get("nodes") or [{}])[0].get("name")
            when = ""
            when_en = ""
            sd = m.get("startDate") or {}
            if sd.get("year"):
                when = f" الموعد المتوقع: {sd['year']}" + (f"/{sd['month']}" if sd.get("month") else "") + "."
                when_en = f" Expected: {sd['year']}" + (f"/{sd['month']}" if sd.get("month") else "") + "."
            if t == "ANIME":
                if prequel:
                    pt = prequel["title"].get("english") or prequel["title"].get("romaji")
                    head = f"الإعلان عن جزء جديد: {title}"
                    body = f"أُعلن رسمياً عن جزء جديد من سلسلة {pt} بعنوان {title}.{when}"
                elif source:
                    st = source["title"].get("english") or source["title"].get("romaji")
                    head = f"الإعلان عن اقتباس أنمي: {title}"
                    body = f"أُعلن رسمياً عن تحويل {st} إلى أنمي بعنوان {title}.{when}"
                else:
                    head = f"أنمي جديد معلن عنه: {title}"
                    body = f"أُضيف أنمي جديد إلى قائمة الأعمال القادمة: {title}.{when}"
                if studio:
                    body += f" الاستوديو: {studio}."
                cat = "أنمي"
            else:
                head = f"مانغا جديدة معلن عنها: {title}"
                body = f"أُضيف عمل جديد إلى قائمة المانغا والمانهوا القادمة: {title}.{when}"
                cat = "مانغا"
            if t == "ANIME":
                if prequel:
                    pt_en = prequel["title"].get("english") or prequel["title"].get("romaji")
                    head_en = f"New season announced: {title}"
                    body_en = f"A new installment in the {pt_en} series, {title}, was officially announced.{when_en}"
                elif source:
                    st_en = source["title"].get("english") or source["title"].get("romaji")
                    head_en = f"Anime adaptation announced: {title}"
                    body_en = f"{st_en} is officially getting an anime adaptation titled {title}.{when_en}"
                else:
                    head_en = f"New anime announced: {title}"
                    body_en = f"A new anime, {title}, has been added to the upcoming slate.{when_en}"
                if studio:
                    body_en += f" Studio: {studio}."
            else:
                head_en = f"New manga announced: {title}"
                body_en = f"A new manga/manhwa title, {title}, has been added to the upcoming slate.{when_en}"
            trailer = m.get("trailer") or {}
            entry = {
                "headline": head, "summary": body, "headline_en": head_en, "summary_en": body_en,
                "category": cat, "source_name": "AniList",
                "source_url": url, "image_url": m["coverImage"]["extraLarge"], "published_at": now,
                "work": {"malId": str(m["idMal"]), "type": t.lower(), "title": title},
            }
            if trailer.get("site", "").lower() == "youtube" and trailer.get("id"):
                entry["trailer"] = {"id": trailer["id"], "site": "youtube", "thumbnail": trailer.get("thumbnail", "")}
            out.append(entry)
            if len(out) >= limit:
                return out
    return out

# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #

def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch, de-duplicate and translate anime news.")
    parser.add_argument("--dry-run", action="store_true", help="print JSON, do not write the file")
    parser.add_argument(
        "--max-per-source",
        type=int,
        default=DEFAULT_PER_SOURCE,
        help=f"items per feed (default {DEFAULT_PER_SOURCE})",
    )
    parser.add_argument("--verbose", action="store_true", help="extra logging")
    args = parser.parse_args()

    started = time.time()
    existing_data = load_existing()
    existing_articles = [a for a in existing_data.get("articles", []) if isinstance(a, dict)]

    blocked_urls = {
        url_key(str(a.get("source_url") or "")) for a in existing_articles
    }
    blocked_urls.discard("")

    published_titles = [
        str(a.get("headline") or "")
        for a in existing_articles[:HISTORY_TITLES]
        if a.get("headline")
    ]

    announcements = [] if args.dry_run else build_announcements(set(blocked_urls))
    log(f"[info] {len(announcements)} new announcement(s) from AniList")
    # Older stored articles get their picture / work link filled in over time
    if not args.dry_run:
        existing_articles = [dict(a) for a in existing_articles]
        recheck_works(existing_articles)
        replace_borrowed_covers(existing_articles)
        existing_articles = enrich(existing_articles, budget=25)
        measure_all(existing_articles)

    raw_items: list[dict[str, str]] = []
    successful_sources = 0
    for source in SOURCES:
        source_items, succeeded = fetch_source(source, max(1, args.max_per_source))
        raw_items.extend(source_items)
        successful_sources += int(succeeded)

    if successful_sources == 0:
        log("[error] all RSS sources failed; keeping existing news data unchanged")
        return 1

    raw_by_id = {item["id"]: item for item in raw_items}

    fresh: list[dict[str, str]] = []
    for item in raw_items:
        key = url_key(item["source_url"])
        if not key or key in blocked_urls:
            continue
        blocked_urls.add(key)
        fresh.append(item)

    log(f"[info] {len(existing_articles)} stored, {len(raw_items)} fetched, {len(fresh)} new")

    if not fresh:
        write_data(
            (merge_with_history(announcements, existing_articles) if announcements else existing_articles),
            dry_run=args.dry_run,
            last_updated=existing_data.get("last_updated"),
        )
        log(f"[done] nothing new; {successful_sources}/{len(SOURCES)} feeds checked")
        return 0

    if args.verbose:
        for item in fresh:
            log(f"  - [{item['source_name']}] {item['title']}")

    if args.dry_run:
        log("[dry-run] raw new items:")
        log(json.dumps(fresh, ensure_ascii=False, indent=2))
        return 0

    if not (os.environ.get("GROQ_API_KEY") or os.environ.get("GEMINI_API_KEY")):
        log("[error] neither GROQ_API_KEY nor GEMINI_API_KEY is available")
        return 1

    try:
        ai_payload = run_ai_in_batches(fresh, published_titles)
    except Exception as exc:  # noqa: BLE001
        log(f"[error] {exc}")
        return 1

    blocked_for_ai = {
        url_key(str(a.get("source_url") or "")) for a in existing_articles
    }
    blocked_for_ai.discard("")

    new_articles = normalize_articles(ai_payload, raw_by_id, blocked_for_ai)
    log(f"[ai] accepted {len(new_articles)} article(s) after merge/filter")

    if not new_articles:
        write_data(
            (merge_with_history(announcements, existing_articles) if announcements else existing_articles),
            dry_run=args.dry_run,
            last_updated=existing_data.get("last_updated"),
        )
        log("[done] AI produced no publishable articles")
        return 0

    new_articles = enrich(new_articles) + announcements
    measure_all(new_articles)
    final_articles = merge_with_history(new_articles, existing_articles)
    write_data(final_articles, dry_run=args.dry_run)

    elapsed = time.time() - started
    log(
        f"[done] {len(new_articles)} new, {len(final_articles)} total "
        f"in {elapsed:.1f}s · last_updated={saudi_now_iso()}"
    )
    return 0


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass
    raise SystemExit(main())
