using System;

namespace Biografen
{
	class Billet
	{
		public Film Film { get; private set; }
		public int Saedenummer { get; private set; }
		public Kunde Kunde { get; private set; }

		public Billet(Film film, int saedenummer, Kunde kunde)
		{
			Film = film;
			Saedenummer = saedenummer;
			Kunde = kunde;
		}

		public void VisBillet()
		{
			Console.WriteLine("Kunde: " + Kunde.Navn);
			Console.WriteLine("Film: " + Film.Titel);
			Console.WriteLine("Sædenummer: " + Saedenummer);
		}
	}
}
