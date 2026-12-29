# Biograf 2.0

[![Build and test](https://github.com/anastasiachyzh/cinema-booking/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/anastasiachyzh/cinema-booking/actions/workflows/ci.yml)

**[Open the booking demo](https://anastasiachyzh.github.io/cinema-booking/)** · [Run with SQLite](#run-with-sqlite) · [Original console project](CONSOLE.md) · [Tests](#tests)

Choose a film, a date and a screening, then reserve up to six seats together. The same seat can be available for the afternoon screening and taken for the evening one. Biograf tracks each seat by **screening ID and seat label**.

[![The English booking screen with two seats selected, three showtimes and a DKK 250 total](preview.png)](https://anastasiachyzh.github.io/cinema-booking/)

## Try it

1. Choose **Cinderella** at **16:30**, select A1 and A2 and press **Reserve seats**.
2. Open **My tickets** and reload the page. Open **My tickets** again to find the saved booking.
3. Switch to **20:00**. A1 and A2 are independent seats at this screening.
4. Cancel the original booking in **My tickets**. Return to **16:30** to see those seats available again.

Use **DA** or **EN** to change the interface language. The seven-day programme has three films, three screenings per film each day and 60 seats per auditorium. Prices, durations and occupied house seats are simulated. Earlier times today remain available for testing. There is no checkout or payment.

| Edition | Where bookings live | What you can try |
| --- | --- | --- |
| [GitHub Pages](https://anastasiachyzh.github.io/cinema-booking/) | This browser's local storage | Explore the interface, save a ticket and cancel it. If storage is blocked, the page warns that tickets only last until reload. |
| [ASP.NET Core](web/Program.cs) | A SQLite file on your computer | Open two different browser profiles to compete for the same seat. Each guest sees only their own tickets. |
| [Original C# console](CONSOLE.md) | A list in memory | Try the five-seat Danish menu from the HTX project. |

## Run with SQLite

Install the .NET 10 SDK. From the repository root, run the following command and open [127.0.0.1:5080](http://127.0.0.1:5080/).

```sh
dotnet run --project web/Biograf.Web.csproj
```

The footer identifies the active storage mode. The local service creates `web/biograf.db` on first use. Set `BIOGRAF_DB` to choose another file. Stop the service with Ctrl+C. To run the original project, use `dotnet run --project Biograf.csproj`.

The server listens on loopback. A random, 30-day HttpOnly cookie identifies each demo guest. Clearing cookies or switching browser profiles loses access to that guest's bookings. The database retains earlier reservations. This is a local learning project with simulated tickets.

## Architecture

```mermaid
flowchart TD
    UI["Seat map and ticket view"] --> Store["Booking store"]
    Store -->|GitHub Pages| Local["Browser storage"]
    Store -->|Local .NET host| API["ASP.NET Core API"]
    API --> Schedule["Seven-day schedule"]
    API --> Cinema["Booking transactions"]
    Cinema --> DB[("SQLite")]
```

Both editions share the [interface](docs/app.js) and [booking store](docs/store.js). The local server supplies its own `runtime.js`. An API failure surfaces as an error so a reservation cannot silently move to browser storage. The standalone demo coordinates simultaneous tabs when the browser supports Web Locks.

| Request | Behaviour |
| --- | --- |
| `GET /api/showings` | Returns the programme with occupied seat labels. |
| `GET /api/bookings` | Lists the current guest's bookings. |
| `POST /api/bookings` | Accepts a `showingId` and an array of 1–6 distinct `seats`. Returns 201 on success, 400 for invalid input, 404 for an unknown screening or 409 for a seat conflict. |
| `DELETE /api/bookings/{id}` | Releases the booking's seats. Returns 204 on success or 404 for a missing or unowned booking. |

## Database

```mermaid
erDiagram
    SHOWINGS ||--o{ BOOKINGS : has
    SHOWINGS ||--o{ SEATS : contains
    BOOKINGS o|--|{ SEATS : reserves
    SHOWINGS {
        TEXT id PK
        TEXT film_id
        TEXT date
        TEXT time
        INTEGER hall
        INTEGER price
    }
    BOOKINGS {
        TEXT id PK
        TEXT guest_id
        TEXT showing_id FK
    }
    SEATS {
        TEXT showing_id PK,FK
        TEXT label PK
        TEXT booking_id FK
    }
```

Only occupied seats have a row. A null booking ID marks a house seat. The composite primary key prevents two guests claiming the same seat at one screening. A booking and its seats are inserted in one [transaction](web/Cinema.cs). If even one seat is taken, the whole request rolls back. Cancelling a booking removes its seats through a cascading foreign key.

## Tests

[GitHub Actions](https://github.com/anastasiachyzh/cinema-booking/actions/workflows/ci.yml) runs the following checks on pushes and pull requests. Local checks require the .NET 10 SDK, Bash, Python 3 and Node.js 22. The API tests use temporary databases.

```sh
dotnet build Biograf.csproj -c Release
bash test.sh
dotnet build web/Biograf.Web.csproj -c Release
python3 web/test_api.py
node --check docs/app.js
node web/test_demo.cjs
```

- [Five console scenarios](test.sh) check the original booking and cancellation behaviour.
- [Seven API tests](web/test_api.py) check the programme, validation, guest isolation, all-or-nothing group bookings, independent screenings, parallel requests and restarts.
- [Browser storage checks](web/test_demo.cjs) cover the simulated schedule, persistence, invalid records, conflict handling and network failures.

## Project history

Anastasiia Chyzh wrote the original Danish C# console application for HTX. The [first portfolio version](https://github.com/anastasiachyzh/cinema-booking/tree/75cae5aa626a917c30a78d54c21c42af11268c13) preserves that design with a sample guest, input handling and tests. The 2.0 interface, ASP.NET Core service, SQLite implementation and additional tests are a subsequent AI-assisted portfolio extension. The three illustrations were generated for this demo.
