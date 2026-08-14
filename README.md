# Hammurabi

Klon klasycznej gry tekstowej **Hammurabi** (David Ahl, *BASIC Computer Games*, 1978) — wierna adaptacja z nowoczesnym interfejsem w przeglądarce.

## Uruchomienie

Możesz **otworzyć `index.html` bezpośrednio** w przeglądarce (dwuklik pliku).

Alternatywnie — lokalny serwer HTTP (np. przy pracy nad kodem):

```bash
npx serve .
```

Następnie otwórz w przeglądarce adres podany przez serwer (np. `http://localhost:3000`).

Alternatywnie: otwórz folder w VS Code / Cursor i użyj rozszerzenia **Live Server**.

## Repozytorium

Ten projekt jest **osobnym repozytorium git**, niezależnym od „Leśna Przygoda”.

### Publikacja na GitHub

1. Utwórz nowe repozytorium na [github.com/new](https://github.com/new) (np. `Hammurabi`, bez README).
2. W terminalu:

```bash
cd hammurabi
git remote add origin https://github.com/TWOJ-LOGIN/Hammurabi.git
git push -u origin main
```

### GitHub Pages (opcjonalnie)

W ustawieniach repozytorium: **Settings → Pages → Source: Deploy from branch → main / root**.
Gra będzie dostępna pod adresem `https://TWOJ-LOGIN.github.io/Hammurabi/`.

## Zasady (jak w oryginale)

- **10 lat** kadencji władczej
- Start: 1000 akrów, 95 ludzi, 2800 buszli ziarna
- Kupno/sprzedaż ziemi (17–26 buszli/akr)
- Wyżywienie: 20 buszli/osobę
- Siew: 1 bushel = 2 akrów; max 10 akrów na osobę
- Losowe plony (1–5 buszli/akr), szczury (~60% szans), zaraza (~20% szans)
- Impeachment przy >45% śmiertelności z głodu w jednym roku
- Ocena kadencji na podstawie średniego głodu i akrów na osobę

## Pliki

- `js/game.js` — silnik gry (logika BASIC)
- `js/app.js` — interfejs użytkownika
- `css/style.css` — styl wizualny

## Źródła

Oparty na oryginalnym kodzie BASIC z [basic-computer-games](https://github.com/coding-horror/basic-computer-games/tree/main/43_Hammurabi).
