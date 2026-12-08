# StarGame pomocnik

Tampermonkey userscript aj lokalne rozsirenie Manifest V3 pre kompatibilne prehliadace.
Funkcie su dostupne z hlavneho menu: **Utok na RR**, **Idealne zaludnenie**,
**Nase sektory**, **Vojna**, **Dostavby**, **Premenovanie planet**, **Misie**
a **Zoldaci**.
Volitelna synchronizacia posiela iba historiu zrebovani do nastaveneho Gistu.
Doplnok nepozaduje pristup k hernemu heslu.
Tampermonkey stahuje instalaciu a aktualizacie z GitHubu.

## Instalacia

### Tampermonkey (odporucane pre Opera a Lemur na Androide)

1. Nainstaluj a povol Tampermonkey v kazdom prehliadaci. Ak prehliadac vyzaduje
   osobitne povolenie spustania userscriptov, postupuj podla upozornenia Tampermonkey.
2. Otvor [instalacny odkaz](https://raw.githubusercontent.com/maykSVK/SGOnlineExt/main/stargame-pomocnik.user.js)
   a potvrd instalaciu v Tampermonkey. Repozitar musi byt verejne dostupny.
3. Vypni povodne rozsirenie StarGame pomocnik, aby nebezali dve verzie.
4. Obnov hernu stranku. Na kazdom zariadeni tento postup vykonas iba raz.

Tampermonkey kontroluje novsie verzie cez `@updateURL` a stahuje ich cez
`@downloadURL`. Interval zavisi od jeho nastaveni; kontrolu mozes vyvolat aj
rucne v sprave skriptov. Aktualizacia teda nie je okamzita po pushi.
Zdroj aj vysledny skript zostavaju v tomto repozitari.

Nastavenia a poslednych 500 logov sa uchovavaju v ulozisku Tampermonkey a
preziju navigaciu aj aktualizaciu skriptu. **Medzi zariadeniami sa automaticky
nesynchronizuju.** Nastavenia povodneho rozsirenia sa automaticky neprenesu;
pri prechode ich nastav znova. Beh utokov a rozpracovane forum su viazane na
aktualnu kartu, nie na vsetky zariadenia. Nespustaj utoky sucasne na viacerych.

### Povodne rozsirenie

1. Otvor `chrome://extensions` alebo `edge://extensions`.
2. Zapni vyvojarsky rezim.
3. Zvol **Nacitat rozbalene / Load unpacked** a vyber tento priecinok.
4. Prihlas sa do hry a obnov hernu stranku. Vpravo sa zobrazi panel.

Integrovanemu prehliadacu VS Code sa panel da vlozit na ukazku, ale bez
nainstalovaneho rozsirenia sa po navigacii sam nenacita. Na trvalu prevadzku
pouzi instalaciu v beznom prehliadaci.

## Pouzitie

Dlhsie nacitania, kontroly a hromadne operacie zobrazuju aktualnu fazu,
priebeh a pripadne chyby. Pri znamom pocte poloziek ukazovatel udava
spracovany pocet z celkoveho poctu; pri strankovani, sledovani NN a inych
operaciach s neznamou dlzkou zobrazuje priebezny stav bez odhadovaneho percenta.
Zastavenie nevrati akcie, ktore uz boli odoslane.

### Zoldaci

V samostatnej sekcii **Zoldaci** tlacidlo **Sledovat** cita ulohu Battle Passu
a aktualnu cenu z jednotiek. Navrat do hlavneho menu sledovanie nezastavi.
Pred prvou zistenou zmenou ceny kontroluje priblizne kazdych 10–20 sekund,
potom kazdych 55–65 sekund. Pri cene striktne nizsej ako limit ulohy overi
stav este raz a nakupi najviac zostavajuci a dostupny pocet. Po potvrdenom
ciastocnom nakupe zobrazi zelene upozornenie a s dalsim nakupom pocka na
zmenu pozorovanej ceny. Cena sa moze vymenit aj bez zmeny cisla; v takom
pripade novy interval nemoze spolahlivo rozpoznat.

Sledovanie funguje len v otvorenej karte; mobilny prehliadac ho moze uspat.
Zamok brani sucasnemu sledovaniu v kartach jedneho prehliadaca, nie na inych
zariadeniach. Nespustaj ho na viacerych zariadeniach naraz. Ak sa po odoslani
nepodari potvrdit narast Battle Passu aj jednotiek, doplnok sa zastavi a
dalsi nakup zablokuje az do rucnej kontroly a potvrdenia. Stop nevrati
uz odoslany nakup.

### Prehlad na hlavnom paneli

Pat kompaktnych riadkov hore na hlavnom prehlade zobrazuje denny bonus, Hernu,
posledne hlasenie NN z rasovej posty, stav dobijania Vala Mal Doran a stav
Odysseana. Zelena znamena OK (alebo na ciele este neda utocit / dobyvat),
oranzova nezname alebo neoverene udaje a cervena potrebnu akciu (napr. Vala UP
s utokom D alebo Odyssean k dobytiu). Kliknutim na riadok otvoris
prislusnu stranku hry; NN otvara **Obchod > Planety**, ale hlasenia sa
nadalej citaju z rasovej posty. Riadky Vala a Odyssean uvadzaju v zatvorke aj
ich aktualnu vojensku silu a otvaraju zoznam **Uprchlici** (`jak=98`) a
**Pribeh** (`jak=102`). Cas poslednej kontroly najdes v popise riadka.
Otvorenie prehladu ani hernej stranky nic
nenacitava navyse. Iba **Aktualizovat** vykona postupne sest kontrolnych GETov
(bonus, Herna, NN, celkove poradie hracov, Uprchlici pre Valu a Pribeh pre Odysseana),
ulozi stav s casom kontroly a zaloguje vysledky. Chyba citania jednej kontroly
nezablokuje ostatne; chyba nacitania, prihlasenia alebo overenia zastavi
postup bez automatickeho opakovania. Chyba historie nezmeni rozpoznany stav
stavky a nepreskoci NN. Zachovana lokalna historia sa moze stale synchronizovat.
V decembri sa navyse skontroluje adventny kalendar a zobrazi sa, ci je dnesna
odmena vybrata alebo dostupna. Vyzdvihnutie sa rozpozna podla otvoreneho policka,
nie podla druhu odmeny. Kontrola odmenu nevybera; nerozpoznany stav
oznaci ako neznamy. Po 24. decembri uvadza, ze kalendar skoncil.
Udaje bonusu z ineho dna, stavky starsie ako sest hodin a stavy Valy/Odysseana
starsie ako hodinu su oznacene ako
nezname; nejde o zivy stav. Okno NN sa prehodnocuje lokalne kazdych 10 sekund
bez dalsich hernych poziadaviek.
Bonus netoci a stavky nepodava. Pri nule zostavajucich pokusov oznaci denny
bonus zelenym stavom Dnesne pokusy vyuzite; pri zostavajucich pokusoch
upozorni na akciu. Ak pocet nevie precitat, zostava stav neznamy.
Kontrola nepotvrdzuje pripadne samostatne prevzatie odmeny.
Stav Herne je zeleny iba pri potvrdenej stavke;
samotny vyskyt slova vsadit nie je dokaz, ze stavka chyba.
Pred hlasenym oknom NN zobrazi cakanie, pocas okna upozorni na kontrolu,
po nom uvadza nezname. Pouziva cas Europe/Prague a zohladnuje polnoc;
hlasenie nie je potvrdenie aktualnej dostupnosti. Priamo vedla riadka NN su dostupne tlacidla
**Sledovať** a **Stop** (sledovanie je mozne spustit kedykolvek, aj mimo okna alebo ked okno nie je zname): po spusteni na stranke
**Obchod > Planety** (`page=obchod&s=3`) sleduje ponuky s nahodnym ludskym
oneskorenim (3,5–9,5 s) oproti pociatocnemu stavu. Pri objaveni novych ponuk
overuje rovnaky nazov a typ aspon jednej NN planety v troch po sebe iducich
nacitaniach skutocnej tabulky obchodu; skryta tabulka sa ignoruje. Pri zmene
planety alebo typu sa overovanie zacina znova. Ani tri kontroly nezarucuju,
ze nejde o falosnu ponuku. Po potvrdeni ulozi cas prveho zachytenia a vykresli
mimo panela cervene upozornenie **MAME NN!**, ktore zmizne kliknutim kamkolvek.
V **Evidencii NN** su oddelene karty pre porovnanie posty a vlastneho odhadu,
rucny zaznam a historiu. Dalsie okno sa pocita pevne 40–60 minut
od posledneho platneho vlastneho zaznamu; cas zistenia moze byt nepresny.
Starsie nastavene intervaly sa ignoruju. Cas NN mozno zadat
rucne alebo upravit, zaznam oznacit za falosny, obnovit alebo vymazat; falosne
zaznamy sa do odhadu nezapocitavaju. Na hlavnom riadku ma prednost neuplynute
okno z vlastneho sledovania, potom neuplynuty rucny zaznam a napokon neuplynute
hlasenie z posty. Ak vsetky uplynuli, stav je neznamy; starsie rucne zadane
okno a nastavenie zdroja sa ignoruju, ale zostavaju ulozene.
Evidencia sa uklada lokalne, neposiela
postu a nesynchronizuje sa s inymi zariadeniami. Rucne sa zadava iba cas:
novy zaznam patri dnesku, mozno zvolit aj vcera. Buduci cas sa odmietne s
hlaskou pri tlacidle. Uprava stareho zaznamu
zachova jeho povodny den. Datum zostava v historii a presne datumy okna v
popise pri prejdeni mysou. Zadany cas pouziva casove pasmo prehliadaca,
odhadovane okno cas hry Europe/Prague. Postu aj vlastne odhady vidno v evidencii.
Aktualizacia je blokovana pocas utokov.
Ak uz v Herni nie su k dispozicii ziadne pokusy (stav `Treba vsadit`), priamo vedla riadka Herne sa zobrazi
tlacidlo **Stavit** a volba **Cisto nahodne**. Kliknutie na
**Stavit** presmeruje na Hernu (`page=obchod&s=6`) a predvyplni 6 cisel (1–25)
vo formulari Super 6 podla vazenej pseudonahody z historickych tahov (alebo
rovnomerne nahodne, ak je zaskrtnuty checkbox). Samotne odoslanie stavky
tlacidlom **Vsadit** ostava na pouzivatelovi. V casti **Historia a Gist** sa
zobrazuju aj najcastejsie tazene cisla zo zachytenych zrebovani.

#### Vojna

Vojna ma dve zalozky: **Moja obrana** a **Utocny prieskum**. V prieskume
zadaj presne meno hraca a klikni na **Nacitat**.
Meno sa porovnava bez rozlisovania velkych a malych pismen, ale diakritika
zostava vyznamna.
Vyber dostupnu planetu a
pozadovanu informaciu; tlacidlo **Odoslat spionaz** ihned odosle jeden utok
s poctom sond podla tabulky (napr. 900 na SDI, 1000 na BS, 1400 na
univerzaly). Uspech nie je zaruceny a sondy mozu padnut. Cooldown ani limit
addon neobchadza a neuspesny utok automaticky neopakuje.
Vysledok odoslanej spionaze sa zvyrazni priamo pod tlacidlom: uspech zelenou,
neuspech cervenou, spolu so stratami sond.

Zistenia z vlastnych spionazi na nacitanych strankach Rozviedky a z novych utokov
cez addon sa ukladaju lokalne spolu s hracom, planetou a casom. Stare hodnoty
mozu byt neaktualne; neznama hodnota nie je nula. Pri neistom vysledku sa
dalsie odoslanie zablokuje az do rucnej kontroly Rozviedky a potvrdenia.
Ak sa pri spracovani podarilo zachytit chybu, jej dovod sa uklada k neistemu
vysledku a zobrazi aj po obnoveni stranky. Pri preruseni prehliadaca nemusi
byt dovod k dispozicii.
Ak bol vysledok uspesny, po kontrole nacitaj hraca znova: doplnok vie importovat
zistenie z nacitanych stranok Rozviedky bez opakovania utoku. Nasledne potvrdenim
**Skontroloval som vysledok** uvolnis blokovany dennik.
Pri zisteni typu planety sa z herneho reportu uklada aj obrazok typu, ak je
dostupny; v karte zisteni sa zobrazi spolu s nazvom vybranej planety a menom
hraca aj po navigacii. Kym typ alebo obrazok nie je znamy, karta to oznaci.
Starsie zistenia bez obrazka ho mozu
doplnit pri nacitani hraca, ak je povodny report na nacitanej stranke
Rozviedky. Bez dostupneho obrazka zostava zobrazeny iba text.
Karta **Preskumane planety** zobrazuje pre vybraneho hraca posledne ulozene
vlastne zistenia planet v nacitanom zozname s casom a dostupnym obrazkom, aj ked typ nie je znamy.
Ak bol zisteny pocet miest, zobrazi sa pri planete spolu s casom posledneho
uspesneho zistenia; neznama hodnota sa nevydava za nulu.
Pri uspesnom nacitani aktualneho zoznamu sa lokalne zistenia vybraneho hraca
pre planety, ktore v nom uz nie su, odstrania. Zistenia inych hracov a neisty
odoslany utok zostanu zachovane. Ak aktualny zoznam nie je overeny alebo sa
nacitanie nepodari, nic sa nemaze; zistenia mimo posledneho nacitaneho zoznamu
sa vsak nezobrazuju. Starsi zoznam nemusi zodpovedat aktualnemu stavu.
Dalsie stranky Rozviedky neobnovia odstranene
zistenia, pokial bola aktualna prislusnost planet overena.
Pri nacitani hraca sa automaticky prehlada najviac 20 stranok Rozviedky
(s odstupom 750 ms) a importuju sa overene vlastne uspesne spionaze.
Ak su dalsie stranky, prehlad ich oznaci a mozes nacitat dalsich 20 tlacidlom.
Po navigacii zostanu zistenia ulozene, no pre dalsie stranky treba hraca znovu
nacitat. Dennik ma limit 10 000 zisteni; pri jeho prekroceni sa import zastavi
bez prepisania starsich zisteni. Neimportuju sa utoky spoluhracov.
Viditelnost a format reportov spoluhracov neboli overene.
Prehlad ukazuje aj aktualne vlastne jednotky a posledne reporty s vybranym
hracom v oboch smeroch (najviac 20 reportov z pociatocnych stranok). Nedava vypocet
zaruceneho uspechu: presny vzorec a bonusy supera nie su potvrdene.
Posledny nacitany hrac, zoznam planet, zvolena planeta a typy, jednotky a
reporty sa ukladaju lokalne a po navigacii obnovia pre ten isty prihlaseny
ucet. Pri obnove sa ucet overi z herneho Prehladu; ak overenie zlyha,
je mozne hraca nacitat rucne. Zobrazeny cas upozornuje, ze ide o ulozeny,
potencialne neaktualny stav. Aktualne udaje nacita tlacidlo **Nacitat**.
Zistenia ziskane este pred touto zmenou zostavaju v existujucom denniku a
zobrazia sa po opatovnom nacitani hraca a vybere planety.
V karte planety vyber typ utoku a klikni **Pripravit utok na planetu**.
Doplnok otvori herny formular pre hraca a po overeni uctu, ciela a dostupnosti
predvyplni vybranu planetu. Jednotky nepredvyplna a utok neodosiela; vsetko
skontroluj a odosli rucne. Navrh plati 10 minut a iba v tej istej karte.
Ak sa formular alebo planeta neda overit, doplnok upozorni a nic nevyplni.

Zalozka **Moja obrana** nacita udaje iba po rucnom kliknuti na **Obnovit**. Zobrazi
posledny ulozeny prehlad aj po navigacii alebo refreshi stranky, bez poziadaviek
do hry. Pri obnove zo storage je oznaceny cas nacitania a upozornenie na
neaktualnost. Neuspesne obnovenie ponecha predchadzajuce data.
Prehlad obsahuje vlastne univerzaly oproti cielu 10 000, planety s deficitom cielovej
obrany a prijate spionazne zaznamy za poslednych 24 hodin. V rozbalovacej casti
**Nastavenia obrany** sa ukladaju minima na planetu (predvolene 200 SDI a 500 BS).
Ulozenie ihned prepocita zobrazeny deficit; nastavenia
zostavaju zachovane po obnoveni stranky.
Ak R.armada nie je dostupna alebo sa jej pocty nedaju precitat, kontrola armady
sa preskoci s upozornenim a zaznamom v logu. Planety, utoky a premenovanie
zostavaju dostupne; neznamy stav armady sa zachova aj po navigacii.
Meno hraca sa automaticky precita z Prehladu > Obecna statistika.
Kompaktny zoznam **Vsetky utoky na mna** so scrollbarom zobrazi cas, utocnika
a vysledok vsetkych typov utokov na hraca (uspesne aj neuspesne), od najnovsieho.
Pouzije sa nativny vyhladavaci filter **Na hrace**, vsetky typy aj vysledky.
Cita vsetky stranky dostupneho dennika bez 24-hodinoveho obmedzenia; starsie
zaznamy, ktore uz hra neponuka, nemoze zobrazit. Zoznam sa obnovuje spolocnym
tlacidlom **Obnovit**. Spionaze za poslednych 24 hodin sa vyberu z toho isteho
dennika bez dalsieho nacitavania. Vyhladavanie je POST do denníka, nie odoslanie utoku.
Zachytene zaznamy sa uchovavaju lokalne 24 hodin; zmeskane zaznamy, ktore uz
hra neposkytuje, nie je mozne doplnit. Nove udalosti sa oznacia a zaloguju.
Pre kazdu dotknutu planetu sa zobrazi jeden riadok s poctom spionazi,
poslednym zaznamom a navrhom unikatneho nazvu vo formate `XXXX-0000-00`.
Zvyraznene tlacidlo **Premenovat** ihned odosle zmenu cez formular
**Planety > Sprava**, bez dalsieho potvrdenia. Pred odoslanim overi hraca,
vlastnictvo, povodny nazov a volnost navrhu; po odoslani overi novy nazov.
Povodny a novy nazov aj vybavene utoky sa ulozia lokalne. Po premenovani sa
pri rovnakych utokoch a spionazach zobrazi **Premenovane**, nie dalsia
akcia. Novy utok na novy nazov planety umozni dalsie premenovanie.
Pri strate odpovede je vysledok oznaceny ako neisty a addon zmenu neposiela
znova; tlacidlo **Obnovit** overi stav podla aktualneho nazvu.
Rovnake **Premenovat** je dostupne aj pri vsetkych prijatych utokoch (vratane
ZHN), ktore uvadzaju presny nazov planety zo zoznamu vlastnych planet. Ak utok neuvadza planetu, ponukne sa
rucny vyber vlastnej planety; addon ciel nehada. Nevlastnena planeta bez
zhody sa nepremenuje.
Kazdy zoznam pouziva rovnaky unikatny navrh nazvu pre danu planetu.

Tlacidlo na presun univerzalov z RA iba predvyplni nativny formular a vyzaduje
rucne potvrdenie v hre. Prehlad planet neposkytuje maximum miest na kazdej
planete, preto sa tato hodnota niekedy zobrazi ako nezname.
Sekcia nevybera ani nespusta utoky na inych hracov.

**Zaplatat** pri planete alebo **Zaplatat vsetky diery** nad zoznamom
odosle zmeny:
najprv premenuje vybrane planety, potom na nich dostavia chybajuce mesta.
Nasledne pouzije hernu hromadnu akciu na naplnenie **vsetkych** planet
nezamestnanymi z vlastnych ponuk a dostavia chybajuce SDI a BS podla minim
Vojny. Ak nie je miesto, zrusi len potrebny pocet vyrobni; ak ich nie je
dostatok, zastavi sa. Premenovanie, stavba a presun sa overuju cerstvym stavom
hry; ak nieco nie je mozne overit, postup sa zastavi. Herny udaj bez uvedeneho
maxima miest sa pri zaplatani povazuje za plny iba pri zelenom oznaceni hry.
Medzi odoslaniami su nahodne prestavky; tlacidlo **Zastavit** neprerusi uz
odoslanu akciu ani nevrati vykonane zmeny. Pri zaplatani je nad zoznamom
viditelna aktualna faza, pocet dokoncanych planet v danej faze a pocet plne
zaplatanych planet. Plne zaplatana je planeta az po overeni obrany.

Pri neistej odpovedi sa dalsie zaplatanie zablokuje aj po obnoveni stranky.
Over skutocny stav v hre a az potom pouzi **Potvrdil som kontrolu**; potvrdenie
moze umoznit opakovanie akcie. Suvisiace operacie su v tej istej karte
blokovane pocas zaplatania; Web Locks chrania pred subeznym zaplatanim,
premenovanim a hromadnou dostavbou v inej karte. Nepouzivaj sucasne ine
herne okna na presun obyvatelov alebo zmenu opravovanych planet.
Presun armady nadalej vyzaduje rucne potvrdenie v hre.

#### Premenovanie planet

Sekcia **Premenovanie planet** po otvoreni nacita vlastne planety z hernej
spravy planet. Vyhladavanie okamzite filtruje podla lubovolnej casti nazvu.
Pri kazdej planete vidiš navrhnuty nahodny nazov; **Premenovat** zmenu ihned
odosle a overi. Pouziva rovnaku kontrolu vlastnictva a historiu ako sekcia
Vojna. Pri neistom vysledku sa akcia neopakuje; **Obnovit** overi stav v hre.

#### TOP 3 celkovo

Kompaktne dlazdice funkcii su v hlavnom prehlade vedla seba. Mensia hlavicka
a medzery setria vysku; dotykove ovladanie na mobile zostava zachovane.
Mala tabulka naspodku hlavneho prehladu ukazuje prvych troch hracov z
**Vesmir > Serazeni > Serazeni hracu** v poradi hry, bez vlastneho zoradovania.
Zobrazuje meno, rasu, pocet planet, populaciu, silu, celkovu rozlohu a dobytia.
Popisy stlpcov su spolocne, nie opakovane pri kazdom hracovi; cele meno
a rasu najdes aj v popise riadka, plne nazvy statistik v popisoch hodnot.
Nadpis aj riadky otvaraju tento rebricek. Udaje a cas kontroly sa uchovavaju
lokalne; bez nacitania alebo pri chybe ukazuje Nezname.
Pouziva spolocne tlacidlo **Aktualizovat** hore, nikdy automaticke nacitanie.

#### Historia zrebovani a Gist

Pri **Aktualizovat** sa z Herne precita posledne a predposledne zrebovanie.
Zaznamy maju cas hry `YYYY-MM-DDTHH:mm` a sest roznych kladnych cisel.
Rovnake casy s rovnakymi cislami sa zlucia; pri konflikte sa nezapisuje
sporny vysledok. Konflikt pri synchronizacii ju zastavi bez prepisania Gistu.
Zmeskane zrebovania addon nedopocitava.
Historia zostava lokalne aj bez Gistu. Nejde o predpoved buducich vysledkov.

V **hlavnom prehlade > Historia a Gist** na kazdom zariadeni zadaj ID alebo odkaz
na svoj Gist a GitHub token classic s jedinym opravnenim `gist`, potom
**Ulozit nastavenia**. Gist musi obsahovat subor `draws.json`:

```json
{"schemaVersion": 1, "draws": []}
```

Public aj Secret Gist funguju rovnako. Secret nie je sukromny: kto pozna
odkaz, moze citat vysledky. Token umoznuje aj pristup k dalsim Gistom uctu.
Uklada sa iba lokalne v Tampermonkey/rozsireni, nie do repozitara, historie,
logu ani Gistu. Ulozisko prehliadaca nie je trezor. Na jednotlivych zariadeniach
odporucame samostatne tokeny s obmedzenou platnostou. Vymazanim tokenu a
ulozenim nastaveni synchronizaciu vypnes.

Iba **Aktualizovat** spusti po kontrolach hry GitHub GET, pripadne PATCH
zlucenej historie a overovaci GET. Ziadne automaticke kontroly ani opakovania.
Pri chybe je historia lokalna; skontroluj hlasenie a neskor aktualizuj rucne.
Gist nema transakcne zlucovanie: overenie zachyti cast subeznych prepisov,
nie vsetky. Lokalne zaznamy sa preto zachovavaju pre dalsie zlucenie.
Ziadne tajne ani herne prihlasovacie udaje sa neodosielaju; token ide len
do GitHub API na autentifikaciu. Tampermonkey si moze pri aktualizacii
vyziadat povolenie pristupu k `api.github.com`.

Na PC zostava povodny panel vpravo hore. Na dotykovych zariadeniach
(mobil/tablet) alebo v okne do 700 CSS pixelov sa predvolene spusti zbalene tlacidlo
**SGO** vpravo dole. Hru neblokuje mimo samotneho tlacidla.
Cela hlavicka je tlacidlo na zbalenie/rozbalenie na PC a zavretie na mobile;
funguje aj klavesmi Enter a medzernik. Na mobile panel znovu otvoris cez SGO.
Kliknutim otvoris panel na vysku dostupnej obrazovky (na tablete najviac
480 px siroky), krizikom alebo Escape ho zavries. Zatvorenie nezastavi utoky;
na ich zastavenie pouzi **Zastavit**. Bodka na tlacidle signalizuje beh/cakanie,
cervena chybu. Po predplneni stavieb alebo fora sa panel na mobile sam skryje,
aby si mohol skontrolovat herny formular. Na PC ostava otvoreny.
Otvoreny/zavrety stav na mobile a zbalenie na PC sa pamataju lokalne aj po
obnoveni stranky, prechode na inu stranku hry alebo aktualizacii skriptu.
Oba rezimy maju vlastny stav, takze zmena sirky okna neprepise zbalenie na PC.

Tlacidlo **Vsetky funkcie** vrati hlavne menu. Utoky so svojim nastavenim
a dennikom su v samostatnom podmenu. Prebiehajuca seria sa otvorenim menu nerusi;
na jej zastavenie pouzi **Zastavit** v podmenu utokov.

### Misie

Sekcia **Misie** sa spusta iba rucne. Tlacidlo **Liečiť a prideliť XP**
prechadza clenov timov, ktore nie su na misii, a pouziva len dostupne casove
liecenie a nahodne rozdelenie vsetkych dostupnych XP. Casove liecenie sa
zacina v hre, neuzdravi clena okamzite. Mrtvych clenov neozivuje.

Tlacidlo **Vyslať tímy** nacita zoznam misii a detaily, uprednostni misie
s vyslovne uvedenou sancou na planetu a nasledne skusa ostatne. Tim vysle
iba pri hre zobrazovanom skore **viac ako 100 %**; 100 % a menej zaznamena
do denniku a preskoci. Diplomaticke misie pouzivaju diplomaticku taktiku,
ostatne pri skore aspon 130 % agresivnu, inak opatrnu. Taktika je uvedena
v denniku. Podla popisu hry agresivna taktika zvysuje riziko zranenia a smrti;
hra neuvádza presny vplyv taktiky na uspech, takze zobrazene skore nie je
zarukou uspechu. Pouziva aktualny zoznam
misii; v hre musi byt aktivny filter **Vsechny**. Hra moze za vyslanie
uctovat suroviny. Dostupnu cenu zobrazuje v denniku; zisk planety nie je
zaruceny. Medzi krokmi su kratke premenlive pauzy, ktore nezarucuju sulad
s pravidlami hry ani ochranu pred detekciou.
Pred prehladavanim misii overi volne timy. Kazdemu postupne vyberie prvu
vhodnu misiu podla priority; detail misie nacita v jednom behu iba raz a
skore ostatnych volnych timov pouzije z neho. Pri odmietnuti hry skusi
dalsiu misiu, pri neistom vysledku zastavi. Skonci po vyslani posledneho timu.
Panel zobrazuje priebeh kontroly clenov aj pocet vyslanych timov.
Sekcia **Takticke timy** obsahuje pripravu aj vyslanie, sekcia **Kozmicke
lode** lodne misie. Kozmicke lode su pred taktickymi timami. Opis a
upozornenia zobrazuju informacne ikony pri prejdeni mysou alebo zamerani.
Sekcie su pod sebou, priebeh a dennik su pod nimi. Ovladanie sa posuva
oddelene od dennika. Chyby su v denniku farebne zvyraznene.

V karte **Lodne misie** nacitanie precita doky a postupne precita misie,
odmeny a ceny pre jednotlive volne lode. Panel upozorni na prazdne hangare
a zobrazi aj lode na misii. Z volnych lodi su predvolene vybrane vsetky
okrem Startera; ich vyber mozno zmenit. Prehlad zobrazuje parametre a odmeny
len tych misii, ktore su dostupne aspon jednej vybranej lodi. Cena za lod
je zobrazena so surovinovymi ikonami hry; rozdielne ceny maju uvedene lode.
Ceny sa pri vyslani kontroluju a uvadzaju v denniku.
Odmeny zobrazuje ikonami hry; ich nazvy su v popise ikon.
Tlacidlo vysle vybrane volne lode, pre ktore hra poskytuje formular;
ostatne zaznamena a preskoci. Pred vyslanim znovu overi zoznam lodi a cenu;
pri zmene treba nacitat udaje znovu. Lode sa mozu poskodit alebo znicit.
Vojensky sprievod sa automaticky nekupuje. Pre kazdu volnu lod sa nacita
jej zoznam misii a cena sa overuje len pri riadkoch, ktore hra neoznacila
cervenou. Zoznam pre jednu lod sa opakovane pouzije z prveho nacitania a
pri ostatnych sa spoji s nacitanim prveho detailu. Ceny sa ulozia do pamate
panelu; vyber lodí a misie nevyvola dalsie poziadavky. Pred vyslanim sa
formular, cena a dostupnost znovu overuju. Priebeh ukazuje pocet overenych
cien, nie pocet roznych misii.

Dennik zostava iba v aktualnej relacii prehliadaca. **Zastaviť** zabrani
dalsim krokom, ale neprerusi uz odoslanu poziadavku. Ak odpoved na akciu
chyba alebo je nejednoznacna, dalsie akcie sa zablokuju az do rucneho
overenia v hre a potvrdenia v paneli; nedochadza k automatickemu opakovaniu.
Zatvorenie karty odstrani aj tento zaznam, preto pri takomto preruseni najprv
over stav v hre.

### Dostavby

- **Nastavenia dostavby** umoznuju nezavisle zapnut a nastavit cele nezaporne
  ciele SDI, BS a parkov. Predvolene su zapnute 200 SDI a 1 000 BS; ciel
  500 parkov je predvolene vypnuty. Spokojnost sa nesleduje.
- Plati **OR**: planeta sa zobrazi, ak ma aspon jednu zapnutu stavbu pod
  cielom. Doplnia sa iba chybajuce pocty; stavby nad cielom sa nerusia.
  Ak nie je zapnuta ziadna stavba, zoznam je prazdny. Vypnute typy sa nikdy
  nestavaju. Zmena nastaveni ihned prepocita ulozene udaje.
- **Obnovit udaje** nacita vsetky planety zo Staveni jedinou poziadavkou.
  Vysledok sa uchovava medzi strankami a je oznaceny ako potencialne
  neaktualny. Obnova ukazuje stav, umoznuje zastavenie a citanie ma
  30-sekundovy limit. Stary prepočet spokojnosti sa nepouziva.
- Karty zobrazuju kazdy chybajuci pocet a pripadne rusenie vyroben.
  Pri oznacenych planetach sa scitaju vsetky stavby, ich ceny a porovnaju
  s nacitanym zostatkom. **Obnovit naq** znovu nacita ceny a zostatok.
  Cenovy odhad nezapocitava pripadnu nahradu za buranie.
- **Predvyplnit** otvori Staveni a predvyplni iba zapnute stavby; potvrdenie
  je rucne. Ak chyba miesto, vyplni aj zaporny pocet vyroben na jeho uvolnenie.
  Ak vyroben nie je dost, akcia je nedostupna. Navrh sa pouzije jednorazovo,
  v tej istej karte, do 10 minut; neprepisuje rozpracovany formular. Bez
  potvrdenia sa planeta po obnoveni vrati.
- **Postavit oznacene** vykona stavby priamo. Pred kazdou znovu overi planétu,
  aktualne pocty aj pravidlo OR, po odoslani overi SDI, BS, parky a vyrobne.
  Medzi planetami je pauza 2,5–6 sekund. **Zastavit** nevrati uz odoslanu
  stavbu. Web Locks brania sucasnej hromadnej stavbe v dalsich kartach.
  Pred POST sa uklada ocakavany vysledok; pri neistom vysledku sa stavba
  naslepo neopakuje a seria sa zastavi. Ostatne typy budov sa neburaju.
  Po otvoreni Staveni sa neisty zaznam porovna s aktualnym stavom a automaticky
  odstrani iba pri presnej zhode. Pri nezhode ho mozes odstranit az po kontrole
  v hre a vyslovnom potvrdeni; zrusenie ochrany moze zopakovat nedokoncenu stavbu.

### Idealne zaludnenie

- **Prepocitat planety** cita Planety > Staveni, Druhy a Obchod > Nezamestnani.
  V obchode prejde aj dalsie stranky, takze vypocet funguje aj nad 200 planetami.
  Prepocet prebehne aj automaticky pri otvoreni sekcie, vybere planety a pred
  predvyplnenim. Su bezne naraz iba jedny nacitavane udaje, nie viac paralelnych
  prepoctov. Planety s nulovym poctom chybajucich vyroben sa v zoznamoch nezobrazuju.
  Pri otvoreni Staveni sa prevezme planeta vybrana v hernom formulari.
  Zmena herneho vyberu prepne aj planetu v doplnku; vlastny vyber v doplnku
  zostava mozny. Ak je herna planeta hotova, zobrazi sa iba oznacenie hotovo,
  nie navrh pre inu planetu. Samotny vyber nic nestavia ani nepredvyplna.
  Tlacidlo **Doplnit nezamestnanych** je aktivne, ak mas na obchodnej planete
  (v sekcii *Nase nabidky*) volnych nezamestnanych. Po kliknuti ich postupne
  presuva (`Presunout`) na planety presne v poradi nasho dropdownu (od
  najvyssieho odhadu narodenych pri idealnom zaludneni), az kym sa ponuky na
  obchodnej planete nevycerpaju alebo kym sa nenaplnia vsetky planety v zozname. Vedla tlacidla si mozes zvolit rezim: predvolene **Nepostavene do maxima** (vsetky planety, kde este nie su postavene vsetky vyrobne / plna kapacita `postavene < max`) alebo **Podla idealu (dropdown)** (len planety, kde chybaju vyrobne do idealu).
- Pre kazdu planetu: `Y = mesta * kapacita_mesta` (cita sa zo stavebneho formulara, napr. `9 000 000` alebo po vylepseni `9 480 000`), `K = 1 + denny prirastok / 100`,
  `idealna populacia = Y / K`. Dennym prirastkom je hodnota z Druhov planet,
  nie spokojenost zo Spravy planet.
- Dropdown aj zoznam planet su zoradene od najvyssieho odhadu narodenych
  pri idealnom zaludneni: `floor(idealna populacia * denny prirastok / 100)`.
  Zohladnuje sa velkost planety aj percento, nie iba samotna porodnost.
  Pri rovnosti rozhoduje nazov a ID. Odhad je cielovy potencial za denny
  prepocet, nie predpoved pri aktualnom stave obyvatelov; vyzaduje doplnenie
  obyvatelov na ideal. Poradie nemeni rucne alebo v hre vybranu planetu.
- Ciel vyroben je `floor((idealna populacia - ostatni zamestnani) / pracovnici vyrobne)`,
  najmenej nula. Pracovnikov vyroben, SDI, BS a laboratorii cita zo stavebneho
  formulara. Aktualne ide o 36 000 / 26 000 / 30 000 / 35 000 ludi.
- Aktualna populacia sa odvodi ako kapacita miest minus kolonka **Lze koupit**
  v obchode. Nezamestnani su rozdiel medzi populaciou a pracovnikmi budov.
  Pri nesuhlase dat sa vypocet zastavi s chybou a vyziada obnovenie.
  Plna zastavanost moze byt v hre zobrazena jedinym cislom bez lomky;
  ak sa rovna kapacite, doplnok ju korektne nacita ako plnu planetu.
  Plne zastavane planety aj planety na cieli alebo nad nim maju na dostavanie
  nulu a su skryte. Ziadna demolicia ani dalsie doplnanie sa pre ne nenavrhuje.
- **Predvyplnit** nastavi zvolenu planetu, rezim pristavovania a cely chybajuci
  pocet vyroben. Pocet sa neoreze na dostupnych nezamestnanych ani stavebne
  miesta; oba limity panel zobrazi. Naqiton a ludi skontroluj pred potvrdenim.
  Prislusny riadok planety v hernej tabulke zvyrazni a posunie do zobrazenia.
  Pri predvyplneni inej planety sa oznacenie presunie; pri rucnej zmene
  planety v stavebnom formulari sa neaktualne oznacenie zrusi.
- Predvyplnenie funguje na Planety > Staveni. Nikdy neklikne na **Postavit**,
  nic nebura ani nepresuva. Ak mas rozpisane ine stavby, odmietne ich prepisat.
  Nadbytocne vyrobne iba oznami. Pohyb nezamestnanych riesis zatial rucne.
- Vypocet vsetkych planet aj predvyplnenie sa zaznamena do spolocneho dennika.

### Utok na RR (Vala a zbehovia)

- Vyber ciela misie: rozbalovaci zoznam nacita hracov z rasy Uprchlici (`page=vesmir&jak=98`).
  V zozname ponuka Valu Mal Doran a hracov s viac ako 1 planetou, spolu s poctom planet a vojenskou silou.
  Hracov s najviac 1 planetou odfiltruje, kedze na nich hra nedovoluje zautocit.

- Panel ma karty **Utoky** a **Dennik**. Nevybrane utoky su kompaktne;
  nastavenia jednotiek a planety sa zobrazuju iba pri vybranych typoch.
  Pocitadla v hlavicke ukazuju pocet vybranych typov a ulozenych udalosti.
  Po spusteni sa otvori dennik; posledna udalost ostava viditelna aj v pate.
  Panel sa da zbalit a karty prepnut klavesmi sipok, Home a End.
- **Obnovit** precita typy, limity, jednotky a planety.
  Nedostupne/nevyvinute typy sa nedaju spustit.
- Zaskrtni iba pozadovane typy. Zadaj pevne pocty alebo klikni na tlacidlo
  s dostupnym poctom: rezim **vsetky** vzdy pred utokom nacita aktualny stav.
- Vyber konkretnu planetu alebo prvu aktualne dostupnu. Ak zvolena konkretna
  planeta zmizne, seria sa zastavi; ciel sa potichu nezmeni.
- **Spustit utoky** po potvrdeni strieda iba vybrane typy. Zostavajuce pocty
  utokov cita z DOM pred kazdym pokusom, nepredpoklada denny limit.
- Vycerpany limit (aj serverova hlaska bez pocitadiel) sa iba zaloguje a dany
  typ sa vyradi zo serie. Ostatne vybrane typy pokracuju. Seria sa dokonci,
  az ked uz nema ziaden aktivny typ; necaka automaticky do dalsieho prepoctu.
- Medzi krokmi je nahodna prestavka 2,5 az 6 sekund a pred odoslanim
  formulara 1,5 az 4 sekundy. Prestavky sa loguju a daju sa zrusit tlacidlom
  **Zastavit**. Nikdy neskracuju cooldown hry. Nezarucuju nerozpoznatelnost
  automatizacie a neobchadzaju overovanie ani pravidla hry.
- Cooldown sa sleduje samostatne pre kazdy typ. Ak server oznami cas, respektuje
  ho s rezervou. Ak oznami iba nutnost cakat, pouzije obmedzeny postupny odstup
  5 az 60 sekund, najviac 5 opakovani bez pokroku. Medzitym skusa iny vybrany typ.
- Kazdy utok ide cez aktualny nativny formular hry, vratane jeho validacie.
  Ziadne obchadzanie CAPTCHA ani overenia. Neznamy vysledok, zmena formulara,
  odhlasenie alebo nedostatok jednotiek seriu zastavi, nie potichu zopakuje.
- **Zastavit** zrusi dalsie kroky, nie uz odoslany utok. Zavretie karty ukonci
  beh; nastavenia a poslednych 500 zaznamov ostanu v lokalnom ulozisku rozsirenia.
- Log obsahuje casy, nacitane zasoby, odoslane pocty, vysledky, chyby a cakanie.
  **Exportovat log** stiahne textovy subor. Nezaznamenavaju sa hesla ani skryte tokeny.

### Nase sektory

- Pod ciarou sa zobrazuju najviac dva dalsie sektory najblizsie k vedeniu:
  remizy a potom najmensia strata na najsilnejsiu inu rasu. Pri rovnosti
  rozhoduje nazov a ID. Nula znamena remizu, zaporne cislo stratu.
  Ak je kandidatov menej, zobrazi sa ich skutocny pocet. Ide o aktualny stav,
  nie historicky trend. Tato cast sa nepridava do hlasenia ani tabulky na fore.

- Pri otvoreni sekcie sa z Mapy nacita rasa prihlaseneho hraca a zo Sektorov
  pocty planet jednotlivych ras. Rasa nie je nastavena napevno.
- Zobrazuju sa iba sektory, kde nasa rasa ma striktne viac planet nez kazda ina
  rasa (vratane Uprchlikov). Remizy a planety mimo sektorov sa vynechaju.
  Ide o vedenie poctom planet, nie o oficialnu podmienku sektorovej odmeny.
- Nasleduje zoradenie od najmensieho naskoku: nase planety minus pocet
  najsilnejsej inej rasy. Pri rovnakom naskoku rozhodne nazov sektora.
  Pri remize superov sa zobrazia vsetky rovnako silne rasy.
  Prehlad pouziva kompaktne riadky s nazvom, pomerom planet, superom a naskokom;
  dlhe nazvy superov su cele dostupne po prejdeni mysou.
- **Predplnit forum** otvori Oznámení vedení a predplni nadpis aj casovo
  oznacenu tabulku s rovnakym poriadkom ako panel. Ak uz si na tomto fore,
  formular sa predplni bez navigacie. Pouziva vlastny BBCode paste handler hry.
  Rozpisany prispevok neprepise, namiesto toho zobrazi chybu.
- **Obnovit** vytvori novy aktualny prehlad. Pred predplnenim skontroluj cas
  nacitania; nejde o automaticke publikovanie ani archiv denných porovnani.
- Hlasenie sa prenasa cez docasne ulozisko aktualnej karty a spracuje sa iba raz.
  Predplnenie je blokovane pocas utokov. Doplnok nevyuziva schranku a ziadny
  prispevok neodosiela; nadpis aj obsah skontroluj a odosli sam.
- Instalovane rozsirenie po aktualizacii znovu nacitaj a obnov hernu kartu.

Pouzivaj len v sulade s pravidlami hry. Rozsirenie nezarucuje vitazstvo ani
bezstratove utoky. Nenechavaj sucasne bezat viac kariet/prehliadacov s automatom
na tom istom ucte; stav cooldownu a behu je viazany na kartu.

## Overenie

### Zostavenie a vydanie userscriptu

Neprepisuj `stargame-pomocnik.user.js` ani `stargame-pomocnik.meta.js` rucne.
Generuju sa zo suborov uvedenych v `manifest.json`, vratane CSS; rozsirenie aj
userscript preto pouzivaju rovnaku implementaciu. Nie su potrebne ziadne zavislosti.

1. Uprav zdroje a zvys verziu rovnako v `package.json` a `manifest.json`.
2. Spusti `npm run build`, potom `npm test` a `npm run check`.
3. Commitni zdroje aj oba vygenerovane subory a pushni na `main`.

Samotny commit bez pushu aktualizaciu nespristupni. Bez zvysenia verzie ju
Tampermonkey nemusi ponuknut. `npm run check` odhali aj neaktualny bundle.

Bez externych zavislosti: `npm test` a `npm run check` (Node.js 18+).
DOM parser a nativne odosielanie treba overit aj v prihlasenej hre.
