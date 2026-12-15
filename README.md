# samenzijn-teamloting

Team loting tool: een offline presentatietool voor de teamindeling van SamenZijn. De vier landenteams blijven zichtbaar; iedere klik of druk op de spatiebalk opent een schermvullende namenanimatie. Na ongeveer vier seconden verschijnt de vooraf vastgelegde naam met een korte confettiviering. Daarna wordt die aan het team toegevoegd.

## Starten

Open `index.html` in een moderne browser. Er is geen installatie, server of internetverbinding nodig.

## De teamindeling voorbereiden

1. Ga op de presentatieweergave naar **Beheer**.
2. Gebruik op het deelnemersoverzicht de verborgen sneltoets **Ctrl+Shift+Alt+L** om de teaminstellingen te openen.
3. Vul per land de captain in.
4. Zet de overige teamleden elk op een eigen regel, in de gewenste volgorde.
5. Kies **Opslaan en naar presentatie**.
6. Gebruik in de presentatie de knop of spatiebalk voor iedere volgende naam.

De presentatie opent standaard zonder teamtoewijzingen. De knop **Beheer** opent alleen een deelnemerslijst zonder teamnamen. Alleen vanaf dat overzicht brengt de verborgen sneltoets **Ctrl+Shift+Alt+L** je naar de instellingen met de vooraf ingestelde toewijzingen.

Captains worden eerst getoond in de volgorde Belize, Burundi, Guyana en Kirgizië. Daarna worden de overige namen per ronde over de teams verdeeld: eerst de eerste naam van elk team, daarna de tweede, enzovoort. Namen die later in de lijst staan komen dus later op het scherm.

De teamindeling wordt in lokale browseropslag op dit apparaat bewaard. **Er worden geen namen naar een server verzonden.** Download desgewenst via **Download reservekopie** een JSON-bestand en bewaar dat veilig. Deel of commit geen reservekopie met echte namen. De broncode van de tool bevat geen deelnemersgegevens.

## Op de informatieavond

- Sluit andere vensters en open de tool op het scherm dat je wilt projecteren.
- Klik op **Volledig scherm** of gebruik de volledig-schermmodus van de browser.
- De knop **Beheer** toont alleen de deelnemerslijst zonder teamindeling.
- Klik op **Start de teamindeling**; daarna werkt de spatiebalk voor iedere volgende naam. Bij elke druk draaien alle namen die nog niet aan bod zijn gekomen ongeveer vier seconden in een overlay voorbij. De naam blijft na de trekking even in beeld met confetti en wordt daarna aan het team toegevoegd.
- De presentatie onthult de vooraf ingestelde lijstvolgorde; de namen worden niet opnieuw willekeurig over teams verdeeld.

De verborgen sneltoets is bedoeld om een toevallige klik tijdens de presentatie op te vangen, niet als beveiliging tegen iemand met technische toegang tot het apparaat. De teamindeling staat in de lokale browseropslag en de clientcode kan worden bekeken. Gebruik dit daarom niet om vertrouwelijke informatie tegen een technisch nieuwsgierige bezoeker te beveiligen.
