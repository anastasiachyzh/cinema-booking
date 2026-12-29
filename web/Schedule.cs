using System.Globalization;

record Showing(string Id, string FilmId, string Date, string Time, int Hall, int Price, string[] Occupied);

static class Schedule
{
    private static readonly (string FilmId, int Hall, string[] Times)[] Films =
    [
        ("askepot", 1, ["13:00", "16:30", "20:00"]),
        ("rapunzel", 2, ["12:30", "15:30", "19:30"]),
        ("havfrue", 3, ["14:00", "17:15", "20:30"])
    ];

    public static IEnumerable<Showing> Week(DateOnly today)
    {
        for (var day = 0; day < 7; day++)
        {
            var date = today.AddDays(day).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            foreach (var (film, hall, times) in Films)
            foreach (var time in times)
            {
                var hour = int.Parse(time[..2], CultureInfo.InvariantCulture);
                var price = hour < 16 ? 85 : hour <= 18 ? 105 : 125;
                var id = $"{date}-{film}-{time.Replace(":", "")}";
                yield return new Showing(id, film, date, time, hall, price, HouseSeats(id));
            }
        }
    }

    public static bool IsSeat(string? seat) =>
        seat is [>= 'A' and <= 'F', >= '1' and <= '9'] or [>= 'A' and <= 'F', '1', '0'];

    public static string[] SortSeats(IEnumerable<string> seats) =>
        seats.OrderBy(s => s[0]).ThenBy(s => s.Length).ThenBy(s => s, StringComparer.Ordinal).ToArray();

    // Match the browser demo by generating the same groups of two or three seats for each showing.
    private static string[] HouseSeats(string id)
    {
        uint seed = 2166136261;
        foreach (var c in id)
            seed = unchecked((seed ^ c) * 16777619);

        List<string> starts = ["B2", "B5", "B8", "C2", "C5", "C8", "D2", "D5", "D8", "E2", "E5", "E8", "A7", "F7"];
        var remaining = 10 + (int)(seed % 10);
        var seats = new List<string>();
        while (remaining > 0)
        {
            seed = unchecked(seed * 1664525 + 1013904223);
            var index = (int)(seed % starts.Count);
            var start = starts[index];
            starts.RemoveAt(index);
            var size = remaining switch
            {
                <= 3 => remaining,
                4 => 2,
                _ => 2 + (int)((seed >> 8) % 2)
            };
            for (var offset = 0; offset < size; offset++)
                seats.Add($"{start[0]}{start[1] - '0' + offset}");
            remaining -= size;
        }
        return seats.ToArray();
    }
}
