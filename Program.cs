using System;
using System.Collections.Generic;

namespace Biografen
{
	class Program
	{
		static void Main(string[] args)
		{
			Console.WriteLine("Velkommen til biografen");


			Film film1 = new Film(1, "Askepot", "Et eventyr om Askepot");
			Film film2 = new Film(2, "Rapunzel", "Et eventyr om Rapunzel");
			Film film3 = new Film(3, "Den Lille Havfrue", "Et eventyr om en havfrue");

			Kunde kunde = new Kunde("Gæst");

			List<Billet> bestillinger = new List<Billet>();




			string valg = "";

			while (valg != "6")
			{
				Console.WriteLine();

				Console.WriteLine("1. Se film");
				Console.WriteLine("2. Bestil billet");
				Console.WriteLine("3. Se mine bestillinger");
				Console.WriteLine("4. Afbestil billet");
				Console.WriteLine("5. Betal for billet");
				Console.WriteLine("6. Afslut");


				Console.Write("Vælg en mulighed: ");

				valg = Console.ReadLine() ?? "6";

				if (valg == "1")
				{
					Console.WriteLine();
					Console.WriteLine("FILM I BIOGRAFEN:");


					film1.VisFilm();
					Console.WriteLine();

					film2.VisFilm();
					Console.WriteLine();

					film3.VisFilm();
				}



				else if (valg == "2")
				{
					Console.WriteLine();
					Console.WriteLine("BESTIL BILLET:");
					Console.WriteLine("Vælg en film:");
					Console.WriteLine("1. " + film1.Titel);
					Console.WriteLine("2. " + film2.Titel);
					Console.WriteLine("3. " + film3.Titel);
					Console.Write("Dit valg: ");

					string filmValg = Console.ReadLine() ?? "";

					Film valgtFilm;

					if (filmValg == "1")
					{
						valgtFilm = film1;
						Console.WriteLine("Du har valgt: Askepot");
					}

					else if (filmValg == "2")
					{
						valgtFilm = film2;
						Console.WriteLine("Du har valgt: Rapunzel");
					}

					else if (filmValg == "3")
					{
						valgtFilm = film3;
						Console.WriteLine("Du har valgt: Den Lille Havfrue");
					}

					else
					{
						Console.WriteLine("Ugyldigt valg.");
						continue;
					}


					Console.WriteLine("Vælg et sædenummer fra 1 til 5:");
					Console.Write("Dit sædenummer: ");

					string saedeValg = Console.ReadLine() ?? "";

					if (!int.TryParse(saedeValg, out int saedenummer) || saedenummer < 1 || saedenummer > 5)

					{
						Console.WriteLine("Ugyldigt sædenummer.");
						continue;
					}

					bool saedeOptaget = false;

					foreach (Billet b in bestillinger)
					{
						if (b.Film.FilmId == valgtFilm.FilmId
						   && b.Saedenummer == saedenummer)
						{
							saedeOptaget = true;
						}
					}

					if (saedeOptaget)
					{
						Console.WriteLine("Dette sæde er allerede bestilt.");
						continue;
					}

					Billet billet = new Billet(valgtFilm, saedenummer, kunde);
					bestillinger.Add(billet);

					Console.WriteLine();

					Console.WriteLine("Din billet er bestilt!");
					billet.VisBillet();
				}

				else if (valg == "3")
				{
					Console.WriteLine();
					Console.WriteLine("MINE BESTILLINGER:");

					if (bestillinger.Count == 0)
					{
						Console.WriteLine("Du har ingen bestillinger.");
					}

					else
					{

						foreach (Billet billet in bestillinger)
						{
							billet.VisBillet();
							Console.WriteLine();
						}
					}
				}


				else if (valg == "4")
				{
					Console.WriteLine();
					Console.WriteLine("AFBESTIL BILLET:");

					if (bestillinger.Count == 0)
					{
						Console.WriteLine("Du har ingen billetter at afbestille.");
					}

					else
					{
						for (int i = 0; i < bestillinger.Count; i++)
						{
							Console.WriteLine((i + 1) + ". " + bestillinger[i].Film.Titel + ", sæde " + bestillinger[i].Saedenummer);
						}


						Console.Write("Vælg den billet, du vil afbestille: ");

						string billetValg = Console.ReadLine() ?? "";

						if (int.TryParse(billetValg, out int nummer)
						&& nummer >= 1
						&& nummer <= bestillinger.Count)

						{
							bestillinger.RemoveAt(nummer - 1);
							Console.WriteLine("Din billet er afbestilt.");
						}

						else
						{
							Console.WriteLine("Ugyldigt valg.");
							continue;
						}

					}
				}


				else if (valg == "5")
				{
					Console.WriteLine("Du har valgt: Betal for billet");
				}
				else if (valg == "6")
				{
					Console.WriteLine("Vi ses");
				}
				else
				{
					Console.WriteLine("Ugyldigt valg. Prøv igen.");
				}

				Console.WriteLine();
			}

		}
	}
}
