@echo off
cd /d "%~dp0"
curl -f -o tools\cache\cards_en.json "https://db.ygoprodeck.com/api/v7/cardinfo.php?misc=yes&format=genesys" || goto fehler
curl -f -o tools\cache\cards_de.json "https://db.ygoprodeck.com/api/v7/cardinfo.php?misc=yes&language=de" || goto fehler
python tools\fetch_decks.py || goto fehler
python tools\fetch_images.py || goto fehler
python tools\build_data.py || goto fehler
echo Fertig.
pause
exit /b
:fehler
echo Es ist ein Fehler aufgetreten. Die Website wurde nicht aktualisiert.
pause
