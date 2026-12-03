from datetime import datetime, timezone

import httpx
import pytest

from packages.data.chaincatcher_provider import ChainCatcherProvider
from packages.data.online_research_provider import OnlineResearchProvider
from packages.data.rss_provider import RSSProvider, RSSSource, feed_published_at


@pytest.mark.parametrize(("published", "expected"), [
    ("2026-12-02T12:15:30.125+08:00", datetime(2026, 12, 2, 4, 15, 30, 125000, tzinfo=timezone.utc)),
    ("bad date", datetime(2026, 12, 3, tzinfo=timezone.utc)),
])
def test_news_feeds_keep_atom_publication_time(monkeypatch, published, expected):
    feed = f"""<feed xmlns="http://www.w3.org/2005/Atom"><entry>
        <title>Market update</title><link href="https://www.chaincatcher.com/article/2285001"/>
        <published>{published}</published><updated>2026-12-03T00:00:00Z</updated>
    </entry></feed>""".encode()
    response = httpx.Response(200, content=feed)
    rss = RSSProvider(sources=[RSSSource("example", "Example", "https://example.org/rss")])
    monkeypatch.setattr(rss, "_fetch", lambda source: response)
    chaincatcher = ChainCatcherProvider(request_get=lambda url, **kwargs: response)
    monkeypatch.setenv("AGENT_ONLINE_RESEARCH_ENABLED", "true")
    monkeypatch.setenv("ONLINE_SEARCH_PROVIDER", "google_news")
    search = OnlineResearchProvider(request_get=lambda url, **kwargs: response)

    assert rss.fetch_latest().documents[0].published_at == expected
    assert chaincatcher._rss_documents()[0].published_at == expected
    assert search.search("latest BTC market")[0].published_at == expected


def test_rss_publication_date_remains_timezone_aware():
    expected = datetime(2026, 12, 2, 4, 15, 30, tzinfo=timezone.utc)
    assert feed_published_at({"published": "Wed, 02 Dec 2026 12:15:30 +0800"}) == expected
    assert feed_published_at({"updated": "2026-12-02T04:15:30"}) == expected
    assert feed_published_at({"published": "bad date", "updated": ""}) is None
