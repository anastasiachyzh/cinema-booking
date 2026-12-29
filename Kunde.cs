using System;

namespace Biografen
{
	class Kunde
	{
		public string Navn { get; private set; }

		public Kunde(string navn)
		{
			Navn = navn;
		}
	}
}
