using System.Security.Cryptography;

var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    ContentRootPath = File.Exists("web/Biograf.Web.csproj") ? Path.GetFullPath("web") : Directory.GetCurrentDirectory(),
    WebRootPath = "../docs"
});

var urls = (builder.Configuration["urls"] ?? "http://127.0.0.1:5080").Split(';', StringSplitOptions.RemoveEmptyEntries);
if (urls.Length == 0 || urls.Any(url => !Uri.TryCreate(url, UriKind.Absolute, out var uri)
    || uri.Host is not ("127.0.0.1" or "localhost" or "[::1]")))
    throw new InvalidOperationException("Biograf only supports localhost, 127.0.0.1 or [::1].");

builder.WebHost.UseUrls(urls);
builder.Configuration["AllowedHosts"] = "localhost;127.0.0.1;[::1]";
var app = builder.Build();
var cinema = new Cinema(builder.Configuration["BIOGRAF_DB"]
    ?? Path.Combine(app.Environment.ContentRootPath, "biograf.db"));

app.Use(async (context, next) =>
{
    var request = context.Request;
    if (request.Headers.TryGetValue("Origin", out var origin)
        && origin != $"{request.Scheme}://{request.Host}")
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }
    context.Response.Headers.CacheControl = "no-store";
    await next();
});

// Route /runtime.js before serving the static copy used by GitHub Pages.
app.UseRouting();
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapGet("/runtime.js", (HttpContext context) =>
{
    GuestId(context);
    return Results.Text("window.BIOGRAF_API=true;", "text/javascript");
});

app.MapGet("/api/showings", () => cinema.Showings());
app.MapGet("/api/bookings", (HttpContext context) => cinema.Bookings(GuestId(context)));

app.MapPost("/api/bookings", (BookingRequest request, HttpContext context) =>
{
    if (string.IsNullOrWhiteSpace(request.ShowingId) || request.Seats is not { Length: >= 1 and <= 6 } seats
        || !seats.All(Schedule.IsSeat) || seats.Distinct().Count() != seats.Length)
        return Results.BadRequest(new { error = "Choose a showing and 1–6 distinct seats." });

    var show = cinema.Showings(request.ShowingId).SingleOrDefault();
    if (show is null)
        return Results.NotFound(new { error = "Showing not found." });

    var booking = new Booking(Guid.NewGuid().ToString(), show.Id, show.FilmId, show.Date, show.Time,
        show.Hall, show.Price, Schedule.SortSeats(seats));
    if (!cinema.TryBook(GuestId(context), booking))
        return Results.Conflict(new { error = "Seat already taken." });

    return Results.Created($"/api/bookings/{booking.Id}", booking);
});

app.MapDelete("/api/bookings/{id}", (string id, HttpContext context) =>
    cinema.Cancel(GuestId(context), id) ? Results.NoContent() : Results.NotFound());

app.Run();

static string GuestId(HttpContext context)
{
    const string key = "biograf_guest";
    if (context.Request.Cookies[key] is { Length: 64 } id && id.All(char.IsAsciiHexDigit))
        return id;

    var guest = RandomNumberGenerator.GetHexString(64, lowercase: true);
    context.Response.Cookies.Append(key, guest, new CookieOptions
    {
        HttpOnly = true,
        SameSite = SameSiteMode.Strict,
        Secure = context.Request.IsHttps,
        MaxAge = TimeSpan.FromDays(30),
        Path = "/"
    });
    return guest;
}

record BookingRequest(string? ShowingId, string[]? Seats);
record Booking(string Id, string ShowingId, string FilmId, string Date, string Time, int Hall, int Price, string[] Seats);
