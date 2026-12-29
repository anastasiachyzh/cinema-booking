using Microsoft.Data.Sqlite;

sealed class Cinema
{
    private readonly string connectionString;
    private readonly Lock seedLock = new();
    private DateOnly seededFrom;

    public Cinema(string path)
    {
        connectionString = new SqliteConnectionStringBuilder { DataSource = path, ForeignKeys = true }.ToString();
        using var db = Open();
        Execute(db, null, """
            CREATE TABLE IF NOT EXISTS showings (
                id TEXT PRIMARY KEY NOT NULL,
                film_id TEXT NOT NULL,
                date TEXT NOT NULL,
                time TEXT NOT NULL,
                hall INTEGER NOT NULL,
                price INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS bookings (
                id TEXT PRIMARY KEY NOT NULL,
                guest_id TEXT NOT NULL,
                showing_id TEXT NOT NULL REFERENCES showings(id),
                UNIQUE (showing_id, id)
            );
            CREATE INDEX IF NOT EXISTS bookings_guest ON bookings(guest_id);
            CREATE TABLE IF NOT EXISTS seats (
                showing_id TEXT NOT NULL REFERENCES showings(id),
                label TEXT NOT NULL CHECK (label GLOB '[A-F][1-9]' OR label GLOB '[A-F]10'),
                booking_id TEXT,
                PRIMARY KEY (showing_id, label),
                FOREIGN KEY (showing_id, booking_id) REFERENCES bookings(showing_id, id) ON DELETE CASCADE
            );
            """);
        EnsureWeek(db);
    }

    private SqliteConnection Open()
    {
        var db = new SqliteConnection(connectionString);
        db.Open();
        return db;
    }

    private static int Execute(SqliteConnection db, SqliteTransaction? tx, string sql,
        params (string Name, object? Value)[] parameters)
    {
        using var command = db.CreateCommand();
        command.Transaction = tx;
        command.CommandText = sql;
        foreach (var (name, value) in parameters)
            command.Parameters.AddWithValue(name, value ?? DBNull.Value);
        return command.ExecuteNonQuery();
    }

    // Keep existing showings across restarts. Add the next day after midnight.
    private DateOnly EnsureWeek(SqliteConnection db)
    {
        lock (seedLock)
        {
            var today = DateOnly.FromDateTime(DateTime.Today);
            if (seededFrom == today)
                return today;

            using var tx = db.BeginTransaction();
            foreach (var show in Schedule.Week(today))
            {
                var added = Execute(db, tx, """
                    INSERT INTO showings (id, film_id, date, time, hall, price)
                    VALUES ($id, $film, $date, $time, $hall, $price)
                    ON CONFLICT(id) DO NOTHING
                    """, ("$id", show.Id), ("$film", show.FilmId), ("$date", show.Date),
                    ("$time", show.Time), ("$hall", show.Hall), ("$price", show.Price));
                if (added == 1)
                    foreach (var seat in show.Occupied)
                        TakeSeat(db, tx, show.Id, seat, null);
            }
            tx.Commit();
            seededFrom = today;
            return today;
        }
    }

    public List<Showing> Showings(string? id = null)
    {
        using var db = Open();
        var today = EnsureWeek(db);
        using var query = db.CreateCommand();
        query.CommandText = """
            SELECT s.id, s.film_id, s.date, s.time, s.hall, s.price, group_concat(t.label)
            FROM showings s JOIN seats t ON t.showing_id = s.id
            WHERE s.date BETWEEN $start AND $end AND ($id IS NULL OR s.id = $id)
            GROUP BY s.id ORDER BY s.date, s.time, s.hall
            """;
        query.Parameters.AddWithValue("$id", (object?)id ?? DBNull.Value);
        query.Parameters.AddWithValue("$start", today);
        query.Parameters.AddWithValue("$end", today.AddDays(6));
        using var rows = query.ExecuteReader();
        var shows = new List<Showing>();
        while (rows.Read())
            shows.Add(new Showing(rows.GetString(0), rows.GetString(1), rows.GetString(2),
                rows.GetString(3), rows.GetInt32(4), rows.GetInt32(5), Schedule.SortSeats(rows.GetString(6).Split(','))));
        return shows;
    }

    public List<Booking> Bookings(string guest)
    {
        using var db = Open();
        using var query = db.CreateCommand();
        query.CommandText = """
            SELECT b.id, s.id, s.film_id, s.date, s.time, s.hall, s.price, group_concat(t.label)
            FROM bookings b JOIN showings s ON s.id = b.showing_id
            JOIN seats t ON t.showing_id = b.showing_id AND t.booking_id = b.id
            WHERE b.guest_id = $guest
            GROUP BY b.id ORDER BY s.date, s.time, s.hall, b.rowid
            """;
        query.Parameters.AddWithValue("$guest", guest);
        using var rows = query.ExecuteReader();
        var bookings = new List<Booking>();
        while (rows.Read())
            bookings.Add(new Booking(rows.GetString(0), rows.GetString(1), rows.GetString(2), rows.GetString(3),
                rows.GetString(4), rows.GetInt32(5), rows.GetInt32(6), Schedule.SortSeats(rows.GetString(7).Split(','))));
        return bookings;
    }

    // House seats have a null booking_id. The same primary key protects all seats.
    private static bool TakeSeat(SqliteConnection db, SqliteTransaction tx, string showing, string seat, string? booking) =>
        Execute(db, tx, """
            INSERT INTO seats(showing_id, label, booking_id) VALUES ($show, $seat, $booking)
            ON CONFLICT(showing_id, label) DO NOTHING
            """, ("$show", showing), ("$seat", seat), ("$booking", booking)) == 1;

    public bool TryBook(string guest, Booking booking)
    {
        using var db = Open();
        using var tx = db.BeginTransaction();
        Execute(db, tx, "INSERT INTO bookings(id, guest_id, showing_id) VALUES ($id, $guest, $show)",
            ("$id", booking.Id), ("$guest", guest), ("$show", booking.ShowingId));
        foreach (var seat in booking.Seats)
            if (!TakeSeat(db, tx, booking.ShowingId, seat, booking.Id))
                return false; // Disposing the uncommitted transaction releases the entire group.
        tx.Commit();
        return true;
    }

    public bool Cancel(string guest, string id)
    {
        using var db = Open();
        return Execute(db, null, "DELETE FROM bookings WHERE id = $id AND guest_id = $guest",
            ("$id", id), ("$guest", guest)) == 1;
    }
}
