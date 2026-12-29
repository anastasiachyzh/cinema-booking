# Cinema booking

A C# console application for booking and cancelling cinema tickets, written as an HTX programming project. The menus and source code are in Danish. Each of the three films has five seats.

## Try it

With the .NET 10 SDK installed, run the following command from the project directory.

```sh
dotnet run --project Biograf.csproj
```

To book a ticket, enter each number separately and press Enter.

| Input | Menu or prompt | What happens |
| --- | --- | --- |
| 2 | Bestil billet | Start a booking |
| 1 | Vælg en film | Choose *Askepot* |
| 5 | Vælg et sædenummer | Reserve seat 5 |
| 3 | Se mine bestillinger | View the ticket |
| 4 | Afbestil billet | List tickets for cancellation |
| 1 | Vælg den billet, du vil afbestille | Cancel the first ticket |
| 6 | Afslut | Exit |

## Original coursework

The project uses three classes. A ticket (`Billet`) links a film (`Film`) and a customer (`Kunde`) to a seat number. The booking loop in [Program.cs](Program.cs) checks the film ID and seat number together. Seat 5 can be booked for two different films, but a second booking for the same film and seat is rejected.

Bookings stay in a `List<Billet>` for one guest until the program closes. Cancelling removes a ticket from the list and frees the seat. The payment menu item is a placeholder.

## Portfolio updates

The original Danish interface and booking logic are preserved. The demo customer is now called *Gæst* and the menu exits when input ends. The English guide, automated console checks and GitHub Actions workflow were added after the school project.

## Tests

Run the following commands with the .NET 10 SDK and Bash.

```sh
dotnet build Biograf.csproj -c Release
bash test.sh
```

[Five console scenarios](test.sh) exercise booking and listing, duplicate seats across films, cancellation and rebooking, invalid input and an invalid cancellation. [GitHub Actions](.github/workflows/ci.yml) runs the same commands on pushes and pull requests.
