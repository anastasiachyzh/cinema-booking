"""In the web directory, run dotnet build -c Release and then python3 test_api.py."""

import json
import os
import socket
import subprocess
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from http.cookiejar import CookieJar
from pathlib import Path
from threading import Barrier
from urllib.error import HTTPError, URLError
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener


WEB = Path(__file__).resolve().parent
DLL = WEB / "bin/Release/net10.0/Biograf.Web.dll"
BOOKINGS = "/api/bookings"


class Browser:
    """Each cinema guest has a separate cookie jar."""

    def __init__(self):
        self.cookies = CookieJar()
        self.http = build_opener(ProxyHandler({}), HTTPCookieProcessor(self.cookies))

    def send(self, url, method="GET", data=None):
        request = Request(url, method=method)
        if data is not None:
            request.add_header("Content-Type", "application/json")
            request.data = json.dumps(data).encode()
        try:
            response = self.http.open(request, timeout=10)
        except HTTPError as error:
            response = error  # Tests also check error responses such as 400 and 409.
        with response:
            return response.status, response.read().decode()


class BiografTest(unittest.TestCase):
    def setUp(self):
        # Give each test a fresh database and reuse it across server restarts.
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.db = Path(folder.name).resolve() / "test.db"
        self.anna, self.bo = Browser(), Browser()
        self.start_server()
        self.show = self.showings()[0]
        self.initial = set(self.show["occupied"])

    def start_server(self):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        env = dict(os.environ, ASPNETCORE_URLS=self.url, BIOGRAF_DB=str(self.db),
                   Logging__LogLevel__Default="Warning")
        self.server = subprocess.Popen(["dotnet", str(DLL)], cwd=WEB, env=env)
        self.addCleanup(self.stop_server, self.server)
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            if self.server.poll() is not None:
                self.fail(f"Server exited with code {self.server.returncode}")
            try:
                status, script = self.anna.send(self.url + "/runtime.js")
            except URLError:
                time.sleep(0.1)
                continue
            self.assertEqual(status, 200)
            self.assertRegex(script, r"window\.BIOGRAF_API\s*=\s*true\b")
            return
        self.fail("Server did not start within 20 seconds")

    @staticmethod
    def stop_server(server):
        if server.poll() is None:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()

    def get(self, browser, path=BOOKINGS):
        status, body = browser.send(self.url + path)
        self.assertEqual(status, 200, body)
        return json.loads(body)

    def showings(self):
        return self.get(self.anna, "/api/showings")

    def occupied(self):
        show = next(s for s in self.showings() if s["id"] == self.show["id"])
        self.assertEqual(len(show["occupied"]), len(set(show["occupied"])))
        return set(show["occupied"])

    def book(self, browser, seats, expected=201):
        data = {"showingId": self.show["id"], "seats": seats}
        status, body = browser.send(self.url + BOOKINGS, "POST", data)
        self.assertEqual(status, expected, body)
        if status == 201:
            return json.loads(body)

    def cancel(self, browser, booking, expected=204):
        url = self.url + BOOKINGS + "/" + booking["id"]
        status, body = browser.send(url, "DELETE")
        self.assertEqual(status, expected, body)

    def test_programme(self):
        films = {
            "askepot": (1, ["13:00", "16:30", "20:00"]),
            "rapunzel": (2, ["12:30", "15:30", "19:30"]),
            "havfrue": (3, ["14:00", "17:15", "20:30"]),
        }
        shows = self.showings()
        by_id = {s["id"]: s for s in shows}
        self.assertEqual(len(shows), 63)
        self.assertEqual(len(by_id), 63)
        valid = {f"{row}{n}" for row in "ABCDEF" for n in range(1, 11)}
        free = {f"{row}{n}" for row in "AF" for n in range(1, 7)}
        for day in range(7):
            when = (date.today() + timedelta(days=day)).isoformat()
            for film, (hall, times) in films.items():
                for start in times:
                    key = f"{when}-{film}-{start.replace(':', '')}"
                    show = by_id[key]
                    price = 85 if start < "16:00" else 105 if start < "19:00" else 125
                    self.assertEqual((show["filmId"], show["date"], show["time"],
                                      show["hall"], show["price"]),
                                     (film, when, start, hall, price), key)
                    taken = set(show["occupied"])
                    self.assertTrue(taken <= valid and taken.isdisjoint(free), key)
                    self.assertEqual(len(taken), len(show["occupied"]), key)

    def test_group_and_ownership(self):
        seats = ["A1", "A2", "A3", "A4", "A5", "A6"]
        booking = self.book(self.anna, seats)
        self.assertIsInstance(booking["id"], str)
        self.assertTrue(booking["id"])
        self.assertEqual(booking["showingId"], self.show["id"])
        self.assertCountEqual(booking["seats"], seats)
        for key in ("filmId", "date", "time", "hall", "price"):
            self.assertEqual(booking[key], self.show[key])
        # CookieJar treats the attribute name as case-sensitive.
        self.assertTrue(any(c.has_nonstandard_attr(key) for c in self.anna.cookies
                            for key in ("HttpOnly", "httponly")))
        self.assertEqual(self.get(self.bo), [])
        self.cancel(self.bo, booking, 404)
        self.assertEqual(self.get(self.anna), [booking])
        self.assertEqual(self.occupied(), self.initial | set(seats))
        self.cancel(self.anna, booking)
        self.cancel(self.anna, booking, 404)
        self.assertEqual(self.get(self.anna), [])
        self.assertEqual(self.occupied(), self.initial)
        new_booking = self.book(self.bo, seats)
        self.assertEqual(self.get(self.bo), [new_booking])
        self.assertEqual(self.get(self.anna), [])

    def test_invalid_requests(self):
        for seats in ([], ["A1"] * 2, ["A1", "G1"], ["A0"], ["F11"], [""],
                      ["A1", "A2", "A3", "A4", "A5", "A6", "F1"], None, "A1"):
            with self.subTest(seats=seats):
                self.book(self.anna, seats, 400)
        for data, expected in [({}, 400), ({"showingId": "unknown", "seats": ["A1"]}, 404)]:
            status, body = self.anna.send(self.url + BOOKINGS, "POST", data)
            self.assertEqual(status, expected, body)
        self.assertEqual(self.get(self.anna), [])
        self.assertEqual(self.occupied(), self.initial)

    def test_overlap_rejects_entire_group(self):
        self.assertTrue(self.initial, "Expected some prebooked seats")
        house_seat = next(iter(self.initial))
        self.book(self.bo, ["A3", house_seat], 409)
        self.assertEqual(self.occupied(), self.initial)
        first = self.book(self.anna, ["A1", "A2"])
        self.book(self.bo, ["A3", "A2", "A4"], 409)
        self.assertEqual(self.get(self.anna), [first])
        self.assertEqual(self.get(self.bo), [])
        self.assertEqual(self.occupied(), self.initial | {"A1", "A2"})
        self.book(self.bo, ["A3", "A4"])

    def test_same_seat_at_two_showings(self):
        self.book(self.anna, ["A1"])
        other = next(s for s in self.showings()
                     if s["hall"] == self.show["hall"] and s["id"] != self.show["id"])
        data = {"showingId": other["id"], "seats": ["A1"]}
        status, body = self.bo.send(self.url + BOOKINGS, "POST", data)
        self.assertEqual(status, 201, body)
        self.cancel(self.bo, json.loads(body))
        self.assertEqual(self.occupied(), self.initial | {"A1"})

    def test_two_people_booking_at_once(self):
        guests = [self.anna, self.bo]
        groups = [["F1", "F2"], ["F3", "F2"]]
        ready = Barrier(2)

        def reserve(i):
            data = {"showingId": self.show["id"], "seats": groups[i]}
            ready.wait(timeout=5)  # Both guests submit their requests together.
            return guests[i].send(self.url + BOOKINGS, "POST", data)

        with ThreadPoolExecutor(max_workers=2) as pool:
            replies = list(pool.map(reserve, [0, 1]))
        codes = [status for status, body in replies]
        self.assertCountEqual(codes, [201, 409], replies)
        winner = codes.index(201)
        booking = json.loads(replies[winner][1])
        self.assertCountEqual(booking["seats"], groups[winner])
        self.assertEqual(self.get(guests[winner]), [booking])
        self.assertEqual(self.get(guests[codes.index(409)]), [])
        self.assertEqual(self.occupied(), self.initial | set(groups[winner]))

    def test_restart(self):
        booking = self.book(self.anna, ["F1"])
        self.assertTrue(self.db.is_file())
        self.stop_server(self.server)
        self.start_server()
        self.assertEqual(self.get(self.anna), [booking])
        self.assertEqual(self.get(self.bo), [])
        self.assertEqual(self.occupied(), self.initial | {"F1"})
        self.cancel(self.anna, booking)
        self.stop_server(self.server)
        self.start_server()
        self.assertEqual(self.get(self.anna), [])
        self.assertEqual(self.occupied(), self.initial)


if __name__ == "__main__":
    if not DLL.is_file():
        raise SystemExit("Run dotnet build -c Release in the web directory first.")
    unittest.main(verbosity=2)
