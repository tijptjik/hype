"""Exercise conversion boundaries without opening a persistent database."""

import json
import unittest
from scripts.eln.catalogue import HOST, awards, links, precise, set_host, text_map


class CatalogueTests(unittest.TestCase):
    def test_dates(self):
        self.assertEqual(precise("2016", None), "2016")
        self.assertEqual(precise("2016", "2016-02"), "2016-02")
        self.assertEqual(precise("2016-02-29", "2016"), "2016-02-29")
        for bad in ["2015", "2016-02-30", "2016-13", "March"]:
            with self.assertRaises(ValueError):
                precise("2016", bad)

    def test_links(self):
        items = json.loads(
            links("Publisher | https://publisher.com/\nhttps://library.com/")
        )["items"]
        self.assertEqual(
            [i["label"]["en"] for i in items], ["Publisher", "library.com"]
        )
        for bad in ["javascript:alert(1)", "http://user:pass@host", "not a link"]:
            with self.assertRaises(ValueError):
                links(bad)

    def test_preservation(self):
        self.assertEqual(awards("• A; B\r\n\nC and D"), "A\nB\nC and D")
        self.assertEqual(
            text_map({"translations": {"zh-hant": {"value": "繁體"}}}),
            {"zh-hant": "繁體"},
        )
        props = {HOST: {"selection": {"propertyValueId": "one"}}}
        catalog = {HOST: {"values": {"two": {"i18n": {"en": {"value": "Different"}}}}}}
        with self.assertRaises(ValueError):
            set_host(None, catalog, props, "Different")
        self.assertEqual(props[HOST]["selection"]["propertyValueId"], "one")
