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

    def test_batches_are_small_newest_first_and_survive_a_failure(self):
        items = [
            {"id": f"x-{n}", "published_at": f"2026-12-{n + 1:02d}T10:00:00+00:00"}
            for n in range(14)
        ]
        asked = []

        def answer(batch, titles):
            asked.append(([i["id"] for i in batch], list(titles)))
            if len(asked) == 2:
                raise RuntimeError("cut off")
            return {"articles": [{"primary_id": batch[0]["id"], "headline": f"h {batch[0]['id']}"}]}

        with patch.object(update_news, "run_ai", side_effect=answer):
            result = update_news.run_ai_in_batches(items, ["old"])

        self.assertEqual([len(ids) for ids, _ in asked], [4, 4, 4, 2])
        self.assertEqual(asked[0][0][0], "x-13")
        self.assertEqual(asked[2][1], ["h x-13", "old"])
        self.assertEqual([a["primary_id"] for a in result["articles"]], ["x-13", "x-5", "x-1"])

    def test_batches_stop_when_the_providers_are_down(self):
        items = [{"id": str(n), "published_at": ""} for n in range(30)]
        with patch.object(update_news, "run_ai", side_effect=RuntimeError("down")) as ai:
            with self.assertRaises(RuntimeError):
                update_news.run_ai_in_batches(items, [])
        self.assertEqual(ai.call_count, 2)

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

    def test_a_title_inside_another_title_is_not_a_match(self):
        score = update_news.title_score
        self.assertEqual(score("Lover", "Beachside Lover"), 0)
        self.assertEqual(score("Monster", "Monster Musume"), 0)
        self.assertEqual(score("One Piece", "ONE PIECE"), 3)
        self.assertEqual(score("Oshi no Ko Season 3", "Oshi no Ko"), 2)
        self.assertEqual(score("Frieren", "Frieren: Beyond Journey's End"), 1)

    def test_wrong_work_links_are_removed_and_right_ones_kept(self):
        def article(headline, mal_id):
            return {"headline_en": headline, "source_name": "X", "work": {"malId": mal_id, "type": "anime", "title": "t"}}

        right, wrong = article("Frieren gets a third season", "1"), article("Lover manga ends", "2")
        media = [
            {"idMal": 1, "title": {"romaji": "Sousou no Frieren", "english": "Frieren: Beyond Journey's End"}, "synonyms": []},
            {"idMal": 2, "title": {"romaji": "Umibe no Koibito", "english": "Beachside Lover"}, "synonyms": []},
        ]
        with patch.object(update_news, "anilist", side_effect=[{"Page": {"media": media}}]):
            update_news.recheck_works([right, wrong])
        self.assertTrue(right["checked"])
        self.assertIn("work", right)
        self.assertNotIn("work", wrong)

    def test_the_article_photo_wins_over_a_borrowed_cover(self):
        cover = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/b1.jpg"
        for photo, expected in (("https://a.test/photo.jpg", "https://a.test/photo.jpg"), ("", cover)):
            item = {"source_name": "Anime Corner", "source_url": "u", "image_url": cover}
            with patch.object(update_news, "page_image", return_value=photo):
                update_news.replace_borrowed_covers([item])
            self.assertEqual(item["image_url"], expected)

    def test_picture_work_stops_at_its_time_limit(self):
        done = []
        update_news.in_parallel(done.append, [1, 2, 3], -1)
        self.assertEqual(done, [])
        update_news.in_parallel(done.append, [1, 2, 3], 5)
        self.assertEqual(sorted(done), [1, 2, 3])

    def test_whole_picture_replaces_a_cropped_one_only_when_it_loads(self):
        crop = "https://www.animenewsnetwork.com/thumbnails/crop600x315/cms/news.9/1/a.jpg"
        whole = "https://www.animenewsnetwork.com/images/cms/news.9/1/a.jpg"
        for sizes, expected in (({whole: (900, 1300), crop: (600, 315)}, whole), ({crop: (600, 315)}, crop)):
            item = {"image_url": crop}
            with patch.object(update_news, "picture_size", side_effect=sizes.get):
                update_news.measure(item)
            self.assertEqual((item["image_url"], item["image_w"]), (expected, sizes[expected][0]))
        merged = update_news.merge_with_history([{**item, "source_url": "https://a.test/1"}], [])
        self.assertEqual((merged[0]["image_w"], merged[0]["image_h"]), (600, 315))


if __name__ == "__main__":
    unittest.main()
