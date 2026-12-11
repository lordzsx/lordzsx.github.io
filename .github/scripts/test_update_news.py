import os
import sys
import unittest
from unittest.mock import Mock, patch

import update_news


class UpdateNewsTests(unittest.TestCase):
    def test_empty_valid_feed_counts_as_success(self):
        response = Mock(
            status_code=200,
            content=b"<rss><channel><title>Empty</title></channel></rss>",
        )
        response.raise_for_status.return_value = None

        with patch.object(update_news.requests, "get", return_value=response):
            items, succeeded = update_news.fetch_source(
                {"id": "test", "name": "Test feed", "url": "https://example.test/rss"},
                5,
            )

        self.assertEqual(items, [])
        self.assertTrue(succeeded)

    def test_gemini_retries_after_invalid_json(self):
        def response_with_text(text):
            response = Mock(status_code=200)
            response.json.return_value = {
                "candidates": [{"content": {"parts": [{"text": text}]}}]
            }
            return response

        responses = [
            response_with_text("not JSON"),
            response_with_text('{"articles": []}'),
        ]
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch.object(update_news, "gemini_models", return_value=["first", "second"]),
            patch.object(update_news.requests, "post", side_effect=responses) as post,
        ):
            result = update_news.call_gemini("system", "user")

        self.assertEqual(result, {"articles": []})
        self.assertEqual(post.call_count, 2)
        self.assertIn("/first:generateContent", post.call_args_list[0].args[0])
        self.assertIn("/second:generateContent", post.call_args_list[1].args[0])
        self.assertIn(
            "responseSchema",
            post.call_args_list[0].kwargs["json"]["generationConfig"],
        )

    def test_gemini_retries_after_wrong_json_shape(self):
        responses = []
        for text in ('{"unexpected": []}', '{"articles": []}'):
            response = Mock(status_code=200)
            response.json.return_value = {
                "candidates": [{"content": {"parts": [{"text": text}]}}]
            }
            responses.append(response)

        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch.object(update_news, "gemini_models", return_value=["first", "second"]),
            patch.object(update_news.requests, "post", side_effect=responses) as post,
        ):
            result = update_news.call_gemini("system", "user")

        self.assertEqual(result, {"articles": []})
        self.assertEqual(post.call_count, 2)

    def test_main_fails_without_overwriting_when_all_feeds_fail(self):
        with (
            patch.object(sys, "argv", ["update_news.py"]),
            patch.object(
                update_news,
                "SOURCES",
                ({"id": "test", "name": "Test", "url": "https://example.test/rss"},),
            ),
            patch.object(
                update_news,
                "load_existing",
                return_value={"articles": [{"headline": "Keep"}]},
            ),
            patch.object(update_news, "fetch_source", return_value=([], False)),
            patch.object(update_news, "write_data") as write_data,
        ):
            result = update_news.main()

        self.assertEqual(result, 1)
        write_data.assert_not_called()

    def test_no_new_articles_updates_check_but_preserves_publish_time(self):
        existing_data = {
            "last_updated": "2026-01-01T10:00:00+03:00",
            "articles": [
                {
                    "headline": "Existing story",
                    "source_url": "https://example.test/story",
                }
            ],
        }
        source = {"id": "test", "name": "Test", "url": "https://example.test/rss"}
        with (
            patch.object(sys, "argv", ["update_news.py"]),
            patch.object(update_news, "SOURCES", (source,)),
            patch.object(update_news, "load_existing", return_value=existing_data),
            patch.object(update_news, "fetch_source", return_value=([], True)),
            patch.object(update_news, "build_announcements", return_value=[]),
            patch.object(update_news, "enrich", side_effect=lambda a, budget=0: a),
            patch.object(update_news, "write_data") as write_data,
        ):
            result = update_news.main()

        self.assertEqual(result, 0)
        write_data.assert_called_once_with(
            existing_data["articles"],
            dry_run=False,
            last_updated=existing_data["last_updated"],
        )


if __name__ == "__main__":
    unittest.main()
