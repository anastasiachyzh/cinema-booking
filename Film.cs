using System;

namespace Biografen
{
	class Film
	{


		public int FilmId { get; private set; }

		public string Titel { get; private set; }

		public string Beskrivelse { get; private set; }

		public Film(int filmId, string titel, string beskrivelse)
		{
			FilmId = filmId;
			Titel = titel;
			Beskrivelse = beskrivelse;
		}

		public void VisFilm()
		{
			Console.WriteLine("Film nummer: " + FilmId);
			Console.WriteLine("Titel: " + Titel);
			Console.WriteLine("Beskrivelse: " + Beskrivelse);
		}

	}
}
