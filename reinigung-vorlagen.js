// Standard-Vorlagen für die Reinigungspläne (Startpunkt, der Chef kann alles anpassen).
// Wird von tagesgeschaeft.html (Tab Reinigung) und den Druckseiten benutzt.
window.REINIGUNG_VORLAGEN = {
 "mittel": {
  "A": {
   "name": "",
   "konz": "",
   "temp": "",
   "zeit": ""
  },
  "B": {
   "name": "",
   "konz": "",
   "temp": "",
   "zeit": ""
  },
  "C": {
   "name": "",
   "konz": "",
   "temp": "",
   "zeit": ""
  }
 },
 "plaene": {
  "toiletten": {
   "name": "Toiletten",
   "abschnitte": [
    {
     "id": "taeglich",
     "name": "Täglich",
     "aufgaben": [
      {
       "id": "t1",
       "text": "WC / Urinal",
       "mittel": "A+B"
      },
      {
       "id": "t2",
       "text": "Waschbecken",
       "mittel": "A"
      },
      {
       "id": "t3",
       "text": "Spiegel",
       "mittel": "A"
      },
      {
       "id": "t4",
       "text": "Türgriffe, Schalter",
       "mittel": "B"
      },
      {
       "id": "t5",
       "text": "Boden wischen",
       "mittel": "A"
      },
      {
       "id": "t6",
       "text": "Mülleimer leeren",
       "mittel": "–"
      },
      {
       "id": "t7",
       "text": "Papier, Seife auffüllen",
       "mittel": "–"
      },
      {
       "id": "t8",
       "text": "Lüften / Fenster",
       "mittel": "–"
      }
     ]
    },
    {
     "id": "woechentlich",
     "name": "Wöchentlich",
     "aufgaben": [
      {
       "id": "t9",
       "text": "Fliesen und Wände abwischen",
       "mittel": "A"
      },
      {
       "id": "t10",
       "text": "Abflüsse und Siphon reinigen",
       "mittel": "A"
      },
      {
       "id": "t11",
       "text": "Spender und Halterungen reinigen",
       "mittel": "A"
      },
      {
       "id": "t12",
       "text": "Bürsten und Putzutensilien reinigen / tauschen",
       "mittel": "A+B"
      }
     ]
    },
    {
     "id": "monatlich",
     "name": "Monatlich",
     "aufgaben": [
      {
       "id": "t13",
       "text": "Fugen und Silikon prüfen",
       "mittel": "A"
      },
      {
       "id": "t14",
       "text": "Lüftungsgitter reinigen",
       "mittel": "A"
      },
      {
       "id": "t15",
       "text": "Leuchten und Decke abstauben",
       "mittel": "A"
      }
     ]
    }
   ]
  },
  "kueche": {
   "name": "Küche",
   "abschnitte": [
    {
     "id": "taeglich",
     "name": "Täglich",
     "aufgaben": [
      {
       "id": "k1",
       "text": "Arbeitsflächen und Schneidebretter desinfizieren",
       "mittel": "A+B"
      },
      {
       "id": "k2",
       "text": "Herd, Pfannen, Fritteuse, Grill reinigen",
       "mittel": "A"
      },
      {
       "id": "k3",
       "text": "Spülbecken und Armaturen reinigen",
       "mittel": "A"
      },
      {
       "id": "k4",
       "text": "Geräte außen abwischen (Ofen, Mixer, Schneider)",
       "mittel": "A"
      },
      {
       "id": "k5",
       "text": "Küchenboden kehren und feucht wischen",
       "mittel": "A"
      },
      {
       "id": "k6",
       "text": "Mülleimer leeren und reinigen",
       "mittel": "A"
      },
      {
       "id": "k7",
       "text": "Lappen und Schwämme wechseln",
       "mittel": "–"
      },
      {
       "id": "k8",
       "text": "Kühlschrank-Griffe und Türen abwischen",
       "mittel": "A+B"
      }
     ]
    },
    {
     "id": "woechentlich",
     "name": "Wöchentlich",
     "aufgaben": [
      {
       "id": "k9",
       "text": "Kühlschränke innen reinigen, Daten prüfen",
       "mittel": "A"
      },
      {
       "id": "k10",
       "text": "Tiefkühler und Kühlzelle prüfen, Eis entfernen",
       "mittel": "A"
      },
      {
       "id": "k11",
       "text": "Fliesen und Spritzwand reinigen",
       "mittel": "A"
      },
      {
       "id": "k12",
       "text": "Bodenabläufe und Fettabscheider reinigen",
       "mittel": "A"
      },
      {
       "id": "k13",
       "text": "Regale und Lagerbereich reinigen",
       "mittel": "A"
      }
     ]
    },
    {
     "id": "monatlich",
     "name": "Monatlich",
     "aufgaben": [
      {
       "id": "k14",
       "text": "Abzugshaube und Fettfilter reinigen",
       "mittel": "A"
      },
      {
       "id": "k15",
       "text": "Backofen und Kombidämpfer tiefenreinigen",
       "mittel": "A"
      },
      {
       "id": "k16",
       "text": "Eismaschine, Spülmaschine entkalken",
       "mittel": "C"
      },
      {
       "id": "k17",
       "text": "Wände, Decken und Lampen reinigen",
       "mittel": "A"
      }
     ]
    }
   ]
  },
  "gastraum": {
   "name": "Gastraum",
   "abschnitte": [
    {
     "id": "taeglich",
     "name": "Täglich",
     "aufgaben": [
      {
       "id": "g1",
       "text": "Tische und Stühle abwischen",
       "mittel": "A"
      },
      {
       "id": "g2",
       "text": "Theke und Kassenbereich reinigen",
       "mittel": "A+B"
      },
      {
       "id": "g3",
       "text": "Speisekarten und Menüständer abwischen",
       "mittel": "B"
      },
      {
       "id": "g4",
       "text": "Boden saugen / kehren und feucht wischen",
       "mittel": "A"
      },
      {
       "id": "g5",
       "text": "Fenster, Glastüren, Spiegel säubern",
       "mittel": "A"
      },
      {
       "id": "g6",
       "text": "Eingangsbereich und Terrasse kehren",
       "mittel": "–"
      },
      {
       "id": "g7",
       "text": "Mülleimer leeren",
       "mittel": "–"
      },
      {
       "id": "g8",
       "text": "Salz, Pfeffer, Zucker, Servietten auffüllen",
       "mittel": "–"
      }
     ]
    },
    {
     "id": "woechentlich",
     "name": "Wöchentlich",
     "aufgaben": [
      {
       "id": "g9",
       "text": "Polster und Sitzbänke absaugen",
       "mittel": "–"
      },
      {
       "id": "g10",
       "text": "Fußleisten und Heizkörper abwischen",
       "mittel": "A"
      },
      {
       "id": "g11",
       "text": "Deko und Regale abstauben",
       "mittel": "–"
      },
      {
       "id": "g12",
       "text": "Getränkeschrank und Kaffeemaschine reinigen",
       "mittel": "A+B"
      },
      {
       "id": "g13",
       "text": "Garderobe und Schirmständer reinigen",
       "mittel": "A"
      }
     ]
    },
    {
     "id": "monatlich",
     "name": "Monatlich",
     "aufgaben": [
      {
       "id": "g14",
       "text": "Fenster innen und außen gründlich reinigen",
       "mittel": "A"
      },
      {
       "id": "g15",
       "text": "Lampen, Lüftungsgitter, Decke abstauben",
       "mittel": "–"
      },
      {
       "id": "g16",
       "text": "Vorhänge und Teppiche reinigen",
       "mittel": "C"
      },
      {
       "id": "g17",
       "text": "Pflanzen pflegen",
       "mittel": "–"
      }
     ]
    }
   ]
  }
 }
};
