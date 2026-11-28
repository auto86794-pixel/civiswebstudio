# Cívis Webstúdió 07

A ZIP a teljes projektet tartalmazza. A meglévő Vercel projekthez tartozó Git-mappába másold a tartalmát, majd a megszokott módon töltsd fel a változtatásokat. A helyi `.git` mappát és a meglévő környezeti változókat tartsd meg.

1. A használt Neon adatbázis SQL Editorában futtasd a `migrations/07.sql` fájlt. A migráció meglévő 06-os adatbázisra készült, ismételten futtatható.
2. A Vercel projekt Storage részén csatlakoztass egy **Private** Vercel Blob tárhelyet. A projekt környezetében a `BLOB_READ_WRITE_TOKEN` változót használja a dokumentumtár.
3. A Vercelben legyen elérhető a `BREVO_API_KEY` és a Brevóban hitelesített feladói cím a `BREVO_SENDER_EMAIL` változóban. Az automatikus értesítés címzettje az `infociviswebstudio@gmail.com`.
4. A változók hozzáadása után indíts új Vercel telepítést. Az `/admin` oldalon próbálj ki egy ajánlatmentést, dokumentumfeltöltést és a két exportot. Az Értesítések menüből próbaüzenet küldhető. Az automatikus értesítést a nyilvános űrlapról beküldött új érdeklődéssel ellenőrizheted.

## Használat

- Ajánlatok. Az ajánlat ügyfélhez és választható projekthez köthető. Az összeg a tételekből számolódik. A PDF-előnézet nyomtatási ablakában válaszd a Mentés PDF-ként lehetőséget. Az ajánlat státuszát az ajánlat szerkesztésénél állíthatod.
- Dokumentumok. Egy projektfájl legfeljebb 3 MB lehet. Letöltéshez adminisztrátori munkamenet szükséges.
- Értesítések. Új érdeklődő adatbázisba mentésekor a rendszer megkísérli a Brevo-küldést. A mentett érdeklődő az adminban akkor is elérhető, ha az e-mail-küldés sikertelen.
- Adatmentés és export. A JSON és az Excel az összes CRM-rekordot és a dokumentumok metaadatait tartalmazza. A fájlok a Dokumentumok menüből tölthetők le.
